/**
 * Type definitions for MCP ProcFS Server
 */

export interface ProcFSResource {
  path: string;
  value: string | number | Record<string, unknown>;
  writable: boolean;
  description: string;
}

export interface CPUInfo {
  model: string;
  cores: number;
  processors: number;
  mhz: number;
}

export interface MemInfo {
  total: number;
  free: number;
  available: number;
  buffers: number;
  cached: number;
  swapTotal: number;
  swapFree: number;
}

export interface LoadAvg {
  one: number;
  five: number;
  fifteen: number;
  runningProcesses: number;
  totalProcesses: number;
}

export interface NetDevStats {
  interface: string;
  rxBytes: number;
  rxPackets: number;
  rxErrors: number;
  rxDropped: number;
  txBytes: number;
  txPackets: number;
  txErrors: number;
  txDropped: number;
}

export interface DiskStats {
  device: string;
  readsCompleted: number;
  readsMerged: number;
  sectorsRead: number;
  timeReading: number;
  writesCompleted: number;
  writesMerged: number;
  sectorsWritten: number;
  timeWriting: number;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  state: string;
  ppid: number;
  threads: number;
  vmSize: number;
  vmRss: number;
}

export interface SysctlParam {
  key: string;
  value: string | number;
  writable: boolean;
}

export interface ProcFSReadRequest {
  path: string;
  format?: 'raw' | 'parsed';
}

export interface ProcFSWriteRequest {
  path: string;
  value: string | number;
}

export interface ProcFSResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export type ProcFSResourceType = 
  | 'cpu'
  | 'memory'
  | 'load'
  | 'network'
  | 'disk'
  | 'process'
  | 'sysctl'
  | 'custom';
