import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  CameraConfigCmdSchema,
  EnrollResultSchema,
  EnrollVoterCmdSchema,
  FaceResultSchema,
  MlToNodeMessageSchema,
  NodeToMlMessageSchema,
  ReidSightingSchema,
  ResetGalleryCmdSchema,
  StartFaceScanCmdSchema,
  SyncFaceGalleryCmdSchema,
  WorkerHealthSchema,
} from './schemas.js';

/** Build combined JSON Schema bundle for Node <-> Python contract verification. */
export function buildContractJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Trinetra Node <-> Python ML Contract',
    version: 1,
    definitions: {
      ReidSighting: zodToJsonSchema(ReidSightingSchema, { $refStrategy: 'none' }),
      FaceResult: zodToJsonSchema(FaceResultSchema, { $refStrategy: 'none' }),
      EnrollResult: zodToJsonSchema(EnrollResultSchema, { $refStrategy: 'none' }),
      WorkerHealth: zodToJsonSchema(WorkerHealthSchema, { $refStrategy: 'none' }),
      CameraConfigCmd: zodToJsonSchema(CameraConfigCmdSchema, { $refStrategy: 'none' }),
      StartFaceScanCmd: zodToJsonSchema(StartFaceScanCmdSchema, { $refStrategy: 'none' }),
      EnrollVoterCmd: zodToJsonSchema(EnrollVoterCmdSchema, { $refStrategy: 'none' }),
      SyncFaceGalleryCmd: zodToJsonSchema(SyncFaceGalleryCmdSchema, { $refStrategy: 'none' }),
      ResetGalleryCmd: zodToJsonSchema(ResetGalleryCmdSchema, { $refStrategy: 'none' }),
      MlToNodeMessage: zodToJsonSchema(MlToNodeMessageSchema, { $refStrategy: 'none' }),
      NodeToMlMessage: zodToJsonSchema(NodeToMlMessageSchema, { $refStrategy: 'none' }),
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  const outPath = path.resolve(
    thisDir,
    '../../../Trinetra-ML/contract/trinetra_contract.schema.json',
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(buildContractJsonSchema(), null, 2) + '\n', 'utf-8');
  console.log(`Exported ML contract JSON Schema to ${outPath}`);
}
