import * as fs from 'fs/promises';
import * as path from 'path';
import {
  CPUInfo,
  MemInfo,
  LoadAvg,
  NetDevStats,
  DiskStats,
  ProcessInfo,
} from '../types/procfs';

/**
 * ProcFS Reader - Handles reading from /proc filesystem
 */
export class ProcFSReader {
  private procRoot: string;

  constructor(procRoot = '/proc') {
    this.procRoot = procRoot;
  }

  /**
   * Read raw file content from procfs
   */
  async readRaw(filePath: string): Promise<string> {
    const fullPath = path.join(this.procRoot, filePath);
    try {
      const content = await fs.readFile(fullPath, 'utf-8');
      return content;
    } catch (error) {
      throw new Error(`Failed to read ${fullPath}: ${(error as Error).message}`);
    }
  }

  /**
   * Check if a path is writable
   */
  async isWritable(filePath: string): Promise<boolean> {
    const fullPath = path.join(this.procRoot, filePath);
    try {
      await fs.access(fullPath, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get CPU information from /proc/cpuinfo
   */
  async getCPUInfo(): Promise<CPUInfo> {
    const content = await this.readRaw('cpuinfo');
    const lines = content.split('\n');
    
    let model = '';
    let cores = 0;
    let processors = 0;
    let mhz = 0;

    for (const line of lines) {
      if (line.startsWith('model name')) {
        if (!model) model = line.split(':')[1].trim();
      } else if (line.startsWith('cpu cores')) {
        cores = parseInt(line.split(':')[1].trim());
      } else if (line.startsWith('processor')) {
        processors++;
      } else if (line.startsWith('cpu MHz')) {
        mhz = parseFloat(line.split(':')[1].trim());
      }
    }

    return { model, cores: cores || processors, processors, mhz };
  }

  /**
   * Get memory information from /proc/meminfo
   */
  async getMemInfo(): Promise<MemInfo> {
    const content = await this.readRaw('meminfo');
    const lines = content.split('\n');
    const memInfo: Record<string, number> = {};

    for (const line of lines) {
      const match = line.match(/^(\w+):\s+(\d+)/);
      if (match) {
        memInfo[match[1]] = parseInt(match[2]);
      }
    }

    return {
      total: memInfo['MemTotal'] || 0,
      free: memInfo['MemFree'] || 0,
      available: memInfo['MemAvailable'] || 0,
      buffers: memInfo['Buffers'] || 0,
      cached: memInfo['Cached'] || 0,
      swapTotal: memInfo['SwapTotal'] || 0,
      swapFree: memInfo['SwapFree'] || 0,
    };
  }

  /**
   * Get load average from /proc/loadavg
   */
  async getLoadAvg(): Promise<LoadAvg> {
    const content = await this.readRaw('loadavg');
    const parts = content.trim().split(/\s+/);

    const [running, total] = parts[3].split('/').map(Number);

    return {
      one: parseFloat(parts[0]),
      five: parseFloat(parts[1]),
      fifteen: parseFloat(parts[2]),
      runningProcesses: running,
      totalProcesses: total,
    };
  }

  /**
   * Get network device statistics from /proc/net/dev
   */
  async getNetDevStats(interfaceName?: string): Promise<NetDevStats[]> {
    const content = await this.readRaw('net/dev');
    const lines = content.split('\n').slice(2); // Skip header lines
    const stats: NetDevStats[] = [];

    for (const line of lines) {
      if (!line.trim()) continue;

      const parts = line.trim().split(/\s+/);
      const iface = parts[0].replace(':', '');

      if (interfaceName && iface !== interfaceName) continue;

      stats.push({
        interface: iface,
        rxBytes: parseInt(parts[1]),
        rxPackets: parseInt(parts[2]),
        rxErrors: parseInt(parts[3]),
        rxDropped: parseInt(parts[4]),
        txBytes: parseInt(parts[9]),
        txPackets: parseInt(parts[10]),
        txErrors: parseInt(parts[11]),
        txDropped: parseInt(parts[12]),
      });
    }

    return stats;
  }

  /**
   * Get disk statistics from /proc/diskstats
   */
  async getDiskStats(deviceName?: string): Promise<DiskStats[]> {
    const content = await this.readRaw('diskstats');
    const lines = content.split('\n');
    const stats: DiskStats[] = [];

    for (const line of lines) {
      if (!line.trim()) continue;

      const parts = line.trim().split(/\s+/);
      const device = parts[2];

      if (deviceName && device !== deviceName) continue;

      stats.push({
        device,
        readsCompleted: parseInt(parts[3]),
        readsMerged: parseInt(parts[4]),
        sectorsRead: parseInt(parts[5]),
        timeReading: parseInt(parts[6]),
        writesCompleted: parseInt(parts[7]),
        writesMerged: parseInt(parts[8]),
        sectorsWritten: parseInt(parts[9]),
        timeWriting: parseInt(parts[10]),
      });
    }

    return stats;
  }

  /**
   * Get process information from /proc/[pid]/
   */
  async getProcessInfo(pid: number): Promise<ProcessInfo> {
    try {
      const statContent = await this.readRaw(`${pid}/stat`);
      const statusContent = await this.readRaw(`${pid}/status`);

      // Parse stat file
      const statMatch = statContent.match(/^(\d+)\s+\((.+)\)\s+(\w)\s+(\d+)/);
      if (!statMatch) {
        throw new Error('Invalid stat format');
      }

      const [, , name, state, ppid] = statMatch;

      // Parse status file
      const statusLines = statusContent.split('\n');
      let threads = 0;
      let vmSize = 0;
      let vmRss = 0;

      for (const line of statusLines) {
        if (line.startsWith('Threads:')) {
          threads = parseInt(line.split(':')[1].trim());
        } else if (line.startsWith('VmSize:')) {
          vmSize = parseInt(line.split(':')[1].trim());
        } else if (line.startsWith('VmRSS:')) {
          vmRss = parseInt(line.split(':')[1].trim());
        }
      }

      return {
        pid,
        name,
        state,
        ppid: parseInt(ppid),
        threads,
        vmSize,
        vmRss,
      };
    } catch (error) {
      throw new Error(`Failed to get process info for PID ${pid}: ${(error as Error).message}`);
    }
  }

  /**
   * List all PIDs
   */
  async listPIDs(): Promise<number[]> {
    const entries = await fs.readdir(this.procRoot);
    const pids: number[] = [];

    for (const entry of entries) {
      const pid = parseInt(entry);
      if (!isNaN(pid)) {
        pids.push(pid);
      }
    }

    return pids.sort((a, b) => a - b);
  }
}
