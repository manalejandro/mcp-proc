import express, { Response } from 'express';
import cors from 'cors';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { ProcFSReader } from './lib/procfs-reader.js';
import { ProcFSWriter } from './lib/procfs-writer.js';
import {
  ProcFSReadRequestSchema,
  ProcFSWriteRequestSchema,
  SysctlWriteRequestSchema,
} from './types/schemas.js';
import { MCPRequest, MCPResponse, MCPErrorCode } from './types/mcp.js';

/**
 * MCP ProcFS Server with SSE support
 */
export class MCPProcFSServerSSE {
  private app: express.Application;
  private reader: ProcFSReader;
  private writer: ProcFSWriter;
  private port: number;
  private clients: Map<string, Response> = new Map();

  constructor(port = 3000) {
    this.app = express();
    this.reader = new ProcFSReader();
    this.writer = new ProcFSWriter();
    this.port = port;

    this.setupMiddleware();
    this.setupSwagger();
    this.setupRoutes();
  }

  private setupMiddleware() {
    this.app.use(cors());
    this.app.use(express.json());

    // Request logging
    this.app.use((req, _res, next) => {
      console.log(`${req.method} ${req.path}`);
      next();
    });
  }

  private setupSwagger() {
    const swaggerDefinition = {
      openapi: '3.0.0',
      info: {
        title: 'MCP ProcFS Server API',
        version: '1.0.0',
        description: 'Model Context Protocol server for reading and modifying Linux procfs values',
        contact: {
          name: 'MCP Contributors',
        },
        license: {
          name: 'MIT',
          url: 'https://opensource.org/licenses/MIT',
        },
      },
      servers: [
        {
          url: `http://localhost:${this.port}`,
          description: 'Development server',
        },
      ],
      tags: [
        {
          name: 'System Information',
          description: 'Endpoints for reading system information',
        },
        {
          name: 'ProcFS',
          description: 'Direct procfs file operations',
        },
        {
          name: 'Sysctl',
          description: 'Kernel parameter management',
        },
        {
          name: 'Process Management',
          description: 'Process control and monitoring',
        },
        {
          name: 'MCP',
          description: 'Model Context Protocol endpoints',
        },
      ],
    };

    const options = {
      swaggerDefinition,
      apis: ['./src/server-sse.ts', './dist/server-sse.js'],
    };

    const swaggerSpec = swaggerJsdoc(options);
    this.app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
    this.app.get('/api-docs.json', (_req, res) => {
      res.json(swaggerSpec);
    });
  }

  private setupRoutes() {
    /**
     * @swagger
     * /health:
     *   get:
     *     summary: Health check endpoint
     *     tags: [System Information]
     *     responses:
     *       200:
     *         description: Server is healthy
     */
    this.app.get('/health', (_req, res) => {
      res.json({ status: 'healthy', timestamp: new Date().toISOString() });
    });

    /**
     * @swagger
     * /mcp/sse:
     *   get:
     *     summary: Server-Sent Events endpoint for MCP
     *     tags: [MCP]
     *     responses:
     *       200:
     *         description: SSE stream established
     *         content:
     *           text/event-stream:
     *             schema:
     *               type: string
     */
    this.app.get('/mcp/sse', (req, res) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const clientId = `client_${Date.now()}_${Math.random()}`;
      this.clients.set(clientId, res);

      // Send initial connection message
      this.sendSSE(res, 'connected', { clientId, timestamp: new Date().toISOString() });

      req.on('close', () => {
        this.clients.delete(clientId);
      });
    });

    /**
     * @swagger
     * /mcp/rpc:
     *   post:
     *     summary: JSON-RPC endpoint for MCP
     *     tags: [MCP]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               jsonrpc:
     *                 type: string
     *                 example: "2.0"
     *               id:
     *                 type: string
     *               method:
     *                 type: string
     *               params:
     *                 type: object
     *     responses:
     *       200:
     *         description: JSON-RPC response
     */
    this.app.post('/mcp/rpc', async (req, res) => {
      const mcpRequest = req.body as MCPRequest;
      const response = await this.handleMCPRequest(mcpRequest);
      res.json(response);
    });

    /**
     * @swagger
     * /api/cpu:
     *   get:
     *     summary: Get CPU information
     *     tags: [System Information]
     *     responses:
     *       200:
     *         description: CPU information
     */
    this.app.get('/api/cpu', async (_req, res) => {
      try {
        const info = await this.reader.getCPUInfo();
        res.json({ success: true, data: info });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/memory:
     *   get:
     *     summary: Get memory information
     *     tags: [System Information]
     *     responses:
     *       200:
     *         description: Memory information
     */
    this.app.get('/api/memory', async (_req, res) => {
      try {
        const info = await this.reader.getMemInfo();
        res.json({ success: true, data: info });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/load:
     *   get:
     *     summary: Get system load average
     *     tags: [System Information]
     *     responses:
     *       200:
     *         description: Load average information
     */
    this.app.get('/api/load', async (_req, res) => {
      try {
        const info = await this.reader.getLoadAvg();
        res.json({ success: true, data: info });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/network:
     *   get:
     *     summary: Get network interface statistics
     *     tags: [System Information]
     *     parameters:
     *       - in: query
     *         name: interface
     *         schema:
     *           type: string
     *         description: Specific interface name
     *     responses:
     *       200:
     *         description: Network statistics
     */
    this.app.get('/api/network', async (req, res) => {
      try {
        const iface = req.query.interface as string | undefined;
        const stats = await this.reader.getNetDevStats(iface);
        res.json({ success: true, data: stats });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/disk:
     *   get:
     *     summary: Get disk I/O statistics
     *     tags: [System Information]
     *     parameters:
     *       - in: query
     *         name: device
     *         schema:
     *           type: string
     *         description: Specific device name
     *     responses:
     *       200:
     *         description: Disk statistics
     */
    this.app.get('/api/disk', async (req, res) => {
      try {
        const device = req.query.device as string | undefined;
        const stats = await this.reader.getDiskStats(device);
        res.json({ success: true, data: stats });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/procfs:
     *   get:
     *     summary: Read a procfs file
     *     tags: [ProcFS]
     *     parameters:
     *       - in: query
     *         name: path
     *         required: true
     *         schema:
     *           type: string
     *         description: Path relative to /proc
     *       - in: query
     *         name: format
     *         schema:
     *           type: string
     *           enum: [raw, parsed]
     *         description: Return format
     *     responses:
     *       200:
     *         description: File contents
     */
    this.app.get('/api/procfs', async (req, res) => {
      try {
        const validated = ProcFSReadRequestSchema.parse(req.query);
        const content = await this.reader.readRaw(validated.path);
        res.json({ success: true, data: content });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/procfs:
     *   post:
     *     summary: Write to a procfs file
     *     tags: [ProcFS]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               path:
     *                 type: string
     *               value:
     *                 oneOf:
     *                   - type: string
     *                   - type: number
     *     responses:
     *       200:
     *         description: Write successful
     */
    this.app.post('/api/procfs', async (req, res) => {
      try {
        const validated = ProcFSWriteRequestSchema.parse(req.body);
        await this.writer.writeRaw(validated.path, validated.value);
        res.json({ success: true });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/sysctl/{key}:
     *   get:
     *     summary: Read a sysctl parameter
     *     tags: [Sysctl]
     *     parameters:
     *       - in: path
     *         name: key
     *         required: true
     *         schema:
     *           type: string
     *         description: Sysctl key
     *     responses:
     *       200:
     *         description: Sysctl parameter value
     */
    this.app.get('/api/sysctl/:key', async (req, res) => {
      try {
        const param = await this.writer.readSysctl(req.params.key);
        res.json({ success: true, data: param });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/sysctl:
     *   post:
     *     summary: Write a sysctl parameter
     *     tags: [Sysctl]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               key:
     *                 type: string
     *               value:
     *                 oneOf:
     *                   - type: string
     *                   - type: number
     *     responses:
     *       200:
     *         description: Sysctl parameter updated
     */
    this.app.post('/api/sysctl', async (req, res) => {
      try {
        const validated = SysctlWriteRequestSchema.parse(req.body);
        const param = await this.writer.writeSysctl(validated.key, validated.value);
        res.json({ success: true, data: param });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/sysctl:
     *   get:
     *     summary: List all sysctl parameters
     *     tags: [Sysctl]
     *     responses:
     *       200:
     *         description: List of sysctl parameters
     */
    this.app.get('/api/sysctl', async (_req, res) => {
      try {
        const params = await this.writer.listSysctl();
        res.json({ success: true, data: params });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/processes:
     *   get:
     *     summary: List all process IDs
     *     tags: [Process Management]
     *     responses:
     *       200:
     *         description: List of PIDs
     */
    this.app.get('/api/processes', async (_req, res) => {
      try {
        const pids = await this.reader.listPIDs();
        res.json({ success: true, data: pids });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/processes/{pid}:
     *   get:
     *     summary: Get process information
     *     tags: [Process Management]
     *     parameters:
     *       - in: path
     *         name: pid
     *         required: true
     *         schema:
     *           type: integer
     *         description: Process ID
     *     responses:
     *       200:
     *         description: Process information
     */
    this.app.get('/api/processes/:pid', async (req, res) => {
      try {
        const pid = parseInt(req.params.pid);
        const info = await this.reader.getProcessInfo(pid);
        res.json({ success: true, data: info });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });

    /**
     * @swagger
     * /api/processes/{pid}/priority:
     *   post:
     *     summary: Set process priority
     *     tags: [Process Management]
     *     parameters:
     *       - in: path
     *         name: pid
     *         required: true
     *         schema:
     *           type: integer
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               priority:
     *                 type: number
     *     responses:
     *       200:
     *         description: Priority updated
     */
    this.app.post('/api/processes/:pid/priority', async (req, res) => {
      try {
        const pid = parseInt(req.params.pid);
        const { priority } = req.body;
        await this.writer.setProcessPriority(pid, priority);
        res.json({ success: true });
      } catch (error) {
        res.status(500).json({ success: false, error: (error as Error).message });
      }
    });
  }

  private sendSSE(res: Response, event: string, data: unknown) {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }

  private async handleMCPRequest(request: MCPRequest): Promise<MCPResponse> {
    try {
      const { method, params, id } = request;

      let result;

      switch (method) {
        case 'tools/list':
          result = await this.listTools();
          break;
        case 'tools/call':
          result = await this.callTool(params?.name as string, params?.arguments as Record<string, unknown>);
          break;
        case 'resources/list':
          result = await this.listResources();
          break;
        case 'resources/read':
          result = await this.readResource(params?.uri as string);
          break;
        default:
          throw new Error(`Unknown method: ${method}`);
      }

      return {
        jsonrpc: '2.0',
        id,
        result,
      };
    } catch (error) {
      return {
        jsonrpc: '2.0',
        id: request.id,
        error: {
          code: MCPErrorCode.InternalError,
          message: (error as Error).message,
        },
      };
    }
  }

  private async listTools() {
    return {
      tools: [
        { name: 'read_procfs', description: 'Read from procfs' },
        { name: 'write_procfs', description: 'Write to procfs' },
        { name: 'get_cpu_info', description: 'Get CPU information' },
        { name: 'get_memory_info', description: 'Get memory information' },
        { name: 'get_load_average', description: 'Get load average' },
        { name: 'get_network_stats', description: 'Get network statistics' },
        { name: 'get_disk_stats', description: 'Get disk statistics' },
        { name: 'read_sysctl', description: 'Read sysctl parameter' },
        { name: 'write_sysctl', description: 'Write sysctl parameter' },
      ],
    };
  }

  private async callTool(name: string, _args: Record<string, unknown>) {
    switch (name) {
      case 'get_cpu_info':
        return await this.reader.getCPUInfo();
      case 'get_memory_info':
        return await this.reader.getMemInfo();
      case 'get_load_average':
        return await this.reader.getLoadAvg();
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  private async listResources() {
    return {
      resources: [
        { uri: 'procfs://cpuinfo', name: 'CPU Information' },
        { uri: 'procfs://meminfo', name: 'Memory Information' },
        { uri: 'procfs://loadavg', name: 'Load Average' },
      ],
    };
  }

  private async readResource(uri: string) {
    const path = uri.replace('procfs://', '');
    let data;

    if (path === 'cpuinfo') {
      data = await this.reader.getCPUInfo();
    } else if (path === 'meminfo') {
      data = await this.reader.getMemInfo();
    } else if (path === 'loadavg') {
      data = await this.reader.getLoadAvg();
    } else {
      throw new Error(`Unknown resource: ${uri}`);
    }

    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify(data, null, 2),
        },
      ],
    };
  }

  async start() {
    return new Promise<void>((resolve) => {
      this.app.listen(this.port, () => {
        console.log(`MCP ProcFS Server SSE running on http://localhost:${this.port}`);
        console.log(`API Documentation: http://localhost:${this.port}/api-docs`);
        console.log(`SSE Endpoint: http://localhost:${this.port}/mcp/sse`);
        console.log(`RPC Endpoint: http://localhost:${this.port}/mcp/rpc`);
        resolve();
      });
    });
  }
}
