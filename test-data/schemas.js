// @ts-check
'use strict';

const { z } = require('zod');

/**
 * Zod schemas for TurbineOps API response body validation.
 * Use .parse(body) on every 201/200 happy-path response body assertion.
 * If the body does not match the schema, zod throws a ZodError — the test will fail with clear field-level details.
 */

const AuthResponseSchema = z.object({
  access_token: z.string().min(1),
  user: z.object({
    id:    z.string(),
    name:  z.string(),
    email: z.string().email(),
    role:  z.enum(['ADMIN', 'ENGINEER', 'VIEWER']),
  }).strict(), // .strict() fails if password/passwordHash sneak in
});

const TurbineSchema = z.object({
  id:           z.string(),
  name:         z.string(),
  manufacturer: z.string().nullable().optional(),
  mwRating:     z.number().nullable().optional(),
  lat:          z.number().nullable().optional(),
  lng:          z.number().nullable().optional(),
  createdAt:    z.string(),
  updatedAt:    z.string(),
});

const InspectionSchema = z.object({
  id:            z.string(),
  date:          z.string(),
  inspectorName: z.string().nullable().optional(),
  dataSource:    z.enum(['DRONE', 'MANUAL']),
  rawPackageUrl: z.string().nullable().optional(),
  turbineId:     z.string(),
  createdAt:     z.string(),
});

const FindingSchema = z.object({
  id:            z.string(),
  category:      z.enum(['BLADE_DAMAGE', 'LIGHTNING', 'EROSION', 'UNKNOWN']),
  severity:      z.number().int().min(1).max(5),
  estimatedCost: z.number(),
  notes:         z.string().nullable().optional(),
  inspectionId:  z.string(),
  createdAt:     z.string(),
});

const RepairPlanSchema = z.object({
  id:                 z.string(),
  inspectionId:       z.string(),
  priority:           z.enum(['HIGH', 'MEDIUM', 'LOW']),
  totalEstimatedCost: z.number(),
  snapshotJson:       z.array(z.object({}).passthrough()),
  createdAt:          z.string(),
});

module.exports = { AuthResponseSchema, TurbineSchema, InspectionSchema, FindingSchema, RepairPlanSchema };
