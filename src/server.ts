import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { ProcFSReader } from './lib/procfs-reader.js';
import { ProcFSWriter } from './lib/procfs-writer.js';
import {
  ProcFSReadRequestSchema,
  ProcFSWriteRequestSchema,
  SysctlReadRequestSchema,
  SysctlWriteRequestSchema,
  ProcessInfoRequestSchema,
  NetworkInterfaceRequestSchema,
  DiskStatsRequestSchema,
} from './types/schemas.js';

/**
 * MCP ProcFS Server - Main server implementation
 */
export class MCPProcFSServer {
  private server: Server;
  private reader: ProcFSReader;
  private writer: ProcFSWriter;

  constructor() {
    this.server = new Server(
      {
        name: 'procfs-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
          resources: {},
        },
      }
    );

    this.reader = new ProcFSReader();
    this.writer = new ProcFSWriter();

    this.setupHandlers();
  }

  private setupHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'read_procfs',
            description: 'Read a file from the /proc filesystem',
            inputSchema: {
              type: 'object',
              properties: {
                path: {
                  type: 'string',
                  description: 'Path relative to /proc (e.g., "cpuinfo", "meminfo")',
                },
                format: {
                  type: 'string',
                  enum: ['raw', 'parsed'],
                  description: 'Return format: raw text or parsed data',
                  default: 'parsed',
                },
              },
              required: ['path'],
            },
          },
          {
            name: 'write_procfs',
            description: 'Write a value to a /proc filesystem file',
            inputSchema: {
              type: 'object',
              properties: {
                path: {
                  type: 'string',
                  description: 'Path relative to /proc',
                },
                value: {
                  type: ['string', 'number'],
                  description: 'Value to write',
                },
              },
              required: ['path', 'value'],
            },
          },
          {
            name: 'get_cpu_info',
            description: 'Get detailed CPU information',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'get_memory_info',
            description: 'Get detailed memory information',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'get_load_average',
            description: 'Get system load average',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'get_network_stats',
            description: 'Get network interface statistics',
            inputSchema: {
              type: 'object',
              properties: {
                interface: {
                  type: 'string',
                  description: 'Specific interface name (optional)',
                },
              },
            },
          },
          {
            name: 'get_disk_stats',
            description: 'Get disk I/O statistics',
            inputSchema: {
              type: 'object',
              properties: {
                device: {
                  type: 'string',
                  description: 'Specific device name (optional)',
                },
              },
            },
          },
          {
            name: 'get_process_info',
            description: 'Get information about a specific process',
            inputSchema: {
              type: 'object',
              properties: {
                pid: {
                  type: 'number',
                  description: 'Process ID',
                },
              },
              required: ['pid'],
            },
          },
          {
            name: 'list_processes',
            description: 'List all process IDs',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'read_sysctl',
            description: 'Read a sysctl kernel parameter',
            inputSchema: {
              type: 'object',
              properties: {
                key: {
                  type: 'string',
                  description: 'Sysctl key (e.g., "net.ipv4.ip_forward")',
                },
              },
              required: ['key'],
            },
          },
          {
            name: 'write_sysctl',
            description: 'Write a sysctl kernel parameter',
            inputSchema: {
              type: 'object',
              properties: {
                key: {
                  type: 'string',
                  description: 'Sysctl key',
                },
                value: {
                  type: ['string', 'number'],
                  description: 'Value to set',
                },
              },
              required: ['key', 'value'],
            },
          },
          {
            name: 'list_sysctl',
            description: 'List all sysctl parameters',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'set_process_priority',
            description: 'Set process priority (nice value)',
            inputSchema: {
              type: 'object',
              properties: {
                pid: {
                  type: 'number',
                  description: 'Process ID',
                },
                priority: {
                  type: 'number',
                  description: 'Nice value (-20 to 19)',
                },
              },
              required: ['pid', 'priority'],
            },
          },
          {
            name: 'set_process_affinity',
            description: 'Set CPU affinity for a process',
            inputSchema: {
              type: 'object',
              properties: {
                pid: {
                  type: 'number',
                  description: 'Process ID',
                },
                cpuList: {
                  type: 'string',
                  description: 'CPU list (e.g., "0,1" or "0-3")',
                },
              },
              required: ['pid', 'cpuList'],
            },
          },
        ],
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'read_procfs': {
            const validated = ProcFSReadRequestSchema.parse(args);
            if (validated.format === 'raw') {
              const content = await this.reader.readRaw(validated.path);
              return {
                content: [{ type: 'text', text: content }],
              };
            } else {
              // Try to parse common files
              let result;
              if (validated.path === 'cpuinfo') {
                result = await this.reader.getCPUInfo();
              } else if (validated.path === 'meminfo') {
                result = await this.reader.getMemInfo();
              } else if (validated.path === 'loadavg') {
                result = await this.reader.getLoadAvg();
              } else {
                const content = await this.reader.readRaw(validated.path);
                return {
                  content: [{ type: 'text', text: content }],
                };
              }
              return {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
              };
            }
          }

          case 'write_procfs': {
            const validated = ProcFSWriteRequestSchema.parse(args);
            await this.writer.writeRaw(validated.path, validated.value);
            return {
              content: [{ type: 'text', text: 'Successfully written' }],
            };
          }

          case 'get_cpu_info': {
            const info = await this.reader.getCPUInfo();
            return {
              content: [{ type: 'text', text: JSON.stringify(info, null, 2) }],
            };
          }

          case 'get_memory_info': {
            const info = await this.reader.getMemInfo();
            return {
              content: [{ type: 'text', text: JSON.stringify(info, null, 2) }],
            };
          }

          case 'get_load_average': {
            const info = await this.reader.getLoadAvg();
            return {
              content: [{ type: 'text', text: JSON.stringify(info, null, 2) }],
            };
          }

          case 'get_network_stats': {
            const validated = NetworkInterfaceRequestSchema.parse(args);
            const stats = await this.reader.getNetDevStats(validated.interface);
            return {
              content: [{ type: 'text', text: JSON.stringify(stats, null, 2) }],
            };
          }

          case 'get_disk_stats': {
            const validated = DiskStatsRequestSchema.parse(args);
            const stats = await this.reader.getDiskStats(validated.device);
            return {
              content: [{ type: 'text', text: JSON.stringify(stats, null, 2) }],
            };
          }

          case 'get_process_info': {
            const validated = ProcessInfoRequestSchema.parse(args);
            const info = await this.reader.getProcessInfo(validated.pid);
            return {
              content: [{ type: 'text', text: JSON.stringify(info, null, 2) }],
            };
          }

          case 'list_processes': {
            const pids = await this.reader.listPIDs();
            return {
              content: [{ type: 'text', text: JSON.stringify(pids, null, 2) }],
            };
          }

          case 'read_sysctl': {
            const validated = SysctlReadRequestSchema.parse(args);
            const param = await this.writer.readSysctl(validated.key);
            return {
              content: [{ type: 'text', text: JSON.stringify(param, null, 2) }],
            };
          }

          case 'write_sysctl': {
            const validated = SysctlWriteRequestSchema.parse(args);
            const param = await this.writer.writeSysctl(validated.key, validated.value);
            return {
              content: [{ type: 'text', text: JSON.stringify(param, null, 2) }],
            };
          }

          case 'list_sysctl': {
            const params = await this.writer.listSysctl();
            return {
              content: [{ type: 'text', text: JSON.stringify(params, null, 2) }],
            };
          }

          case 'set_process_priority': {
            const { pid, priority } = args as { pid: number; priority: number };
            await this.writer.setProcessPriority(pid, priority);
            return {
              content: [{ type: 'text', text: `Priority set to ${priority} for PID ${pid}` }],
            };
          }

          case 'set_process_affinity': {
            const { pid, cpuList } = args as { pid: number; cpuList: string };
            await this.writer.setProcessAffinity(pid, cpuList);
            return {
              content: [{ type: 'text', text: `CPU affinity set to ${cpuList} for PID ${pid}` }],
            };
          }

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: `Error: ${(error as Error).message}` }],
          isError: true,
        };
      }
    });

    // List available resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      return {
        resources: [
          {
            uri: 'procfs://cpuinfo',
            name: 'CPU Information',
            description: 'Detailed CPU information from /proc/cpuinfo',
            mimeType: 'application/json',
          },
          {
            uri: 'procfs://meminfo',
            name: 'Memory Information',
            description: 'Memory statistics from /proc/meminfo',
            mimeType: 'application/json',
          },
          {
            uri: 'procfs://loadavg',
            name: 'Load Average',
            description: 'System load average from /proc/loadavg',
            mimeType: 'application/json',
          },
          {
            uri: 'procfs://net/dev',
            name: 'Network Statistics',
            description: 'Network interface statistics',
            mimeType: 'application/json',
          },
          {
            uri: 'procfs://diskstats',
            name: 'Disk Statistics',
            description: 'Disk I/O statistics',
            mimeType: 'application/json',
          },
        ],
      };
    });

    // Read resource contents
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const uri = request.params.uri;
      const path = uri.replace('procfs://', '');

      try {
        let result;
        if (path === 'cpuinfo') {
          result = await this.reader.getCPUInfo();
        } else if (path === 'meminfo') {
          result = await this.reader.getMemInfo();
        } else if (path === 'loadavg') {
          result = await this.reader.getLoadAvg();
        } else if (path === 'net/dev') {
          result = await this.reader.getNetDevStats();
        } else if (path === 'diskstats') {
          result = await this.reader.getDiskStats();
        } else {
          throw new Error(`Unknown resource: ${uri}`);
        }

        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        throw new Error(`Failed to read resource ${uri}: ${(error as Error).message}`);
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('MCP ProcFS Server running on stdio');
  }
}
