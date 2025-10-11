import { z } from 'zod';

/**
 * Zod schemas for validation
 */

export const ProcFSReadRequestSchema = z.object({
  path: z.string().min(1),
  format: z.enum(['raw', 'parsed']).optional().default('parsed'),
});

export const ProcFSWriteRequestSchema = z.object({
  path: z.string().min(1),
  value: z.union([z.string(), z.number()]),
});

export const SysctlReadRequestSchema = z.object({
  key: z.string().min(1),
});

export const SysctlWriteRequestSchema = z.object({
  key: z.string().min(1),
  value: z.union([z.string(), z.number()]),
});

export const ProcessInfoRequestSchema = z.object({
  pid: z.number().int().positive(),
});

export const NetworkInterfaceRequestSchema = z.object({
  interface: z.string().optional(),
});

export const DiskStatsRequestSchema = z.object({
  device: z.string().optional(),
});

export const MCPRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]),
  method: z.string(),
  params: z.record(z.unknown()).optional(),
});

export const MCPResponseSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]),
  result: z.unknown().optional(),
  error: z.object({
    code: z.number(),
    message: z.string(),
    data: z.unknown().optional(),
  }).optional(),
});

export type ProcFSReadRequestType = z.infer<typeof ProcFSReadRequestSchema>;
export type ProcFSWriteRequestType = z.infer<typeof ProcFSWriteRequestSchema>;
export type SysctlReadRequestType = z.infer<typeof SysctlReadRequestSchema>;
export type SysctlWriteRequestType = z.infer<typeof SysctlWriteRequestSchema>;
export type ProcessInfoRequestType = z.infer<typeof ProcessInfoRequestSchema>;
export type NetworkInterfaceRequestType = z.infer<typeof NetworkInterfaceRequestSchema>;
export type DiskStatsRequestType = z.infer<typeof DiskStatsRequestSchema>;
