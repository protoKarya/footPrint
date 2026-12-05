// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Project CRUD — nestGate footprint.* primary; FS only if nestGate fails.
 */
import type { Express, Request, Response } from 'express';
import { readdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProjectFile, SaveResponse, DeleteResponse, ErrorResponse } from '../types/project.js';
import { PROJECTS_PATH } from '../constants.js';
import { createNeuralApiClient, type NeuralApiClient } from '../neural-api.js';

function sanitizeProjectName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function projectToBase64(project: ProjectFile): string {
  return Buffer.from(JSON.stringify(project), 'utf8').toString('base64');
}

function decodeCasPayload(cas: {
  content_base64?: string;
  content?: string;
  data?: string;
}): ProjectFile | null {
  const b64 = cas.content_base64 ?? cas.content ?? cas.data;
  if (typeof b64 !== 'string' || b64.length === 0) return null;
  const raw = b64.trimStart().startsWith('{') ? b64 : Buffer.from(b64, 'base64').toString('utf8');
  return JSON.parse(raw) as ProjectFile;
}

async function loadFromNestgate(
  neuralApi: NeuralApiClient,
  projectId: string,
): Promise<ProjectFile | null> {
  const got = await neuralApi.call<{
    revision?: { hash?: string };
    current_revision?: string;
    content_base64?: string;
  }>('footprint.get', { project_id: projectId });

  if (typeof got.content_base64 === 'string') {
    return decodeCasPayload({ content_base64: got.content_base64 });
  }

  const hash = got.revision?.hash ?? got.current_revision;
  if (!hash) return null;

  const cas = await neuralApi.call<{ content_base64?: string; content?: string; data?: string }>(
    'content.get',
    { family: 'footprint', hash },
  );
  return decodeCasPayload(cas);
}

export function registerProjectRoutes(
  app: Express,
  projectsDir: string,
  neuralApi: NeuralApiClient = createNeuralApiClient(),
): void {
  app.get(PROJECTS_PATH, async (_req: Request, res: Response) => {
    try {
      const list = await neuralApi.call<{ projects?: Array<{ project_id?: string }> }>('footprint.list', {});
      const ids = (list.projects ?? [])
        .map((p) => p.project_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);
      res.json(ids);
      return;
    } catch {
      // FS fallback
    }
    try {
      const files = await readdir(projectsDir);
      const projects = files.filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', ''));
      res.json(projects);
    } catch {
      res.status(500).json({ error: 'Failed to list projects' } satisfies ErrorResponse);
    }
  });

  app.get(`${PROJECTS_PATH}/:name`, async (req: Request<{ name: string }>, res: Response) => {
    const safeName = sanitizeProjectName(req.params.name ?? '');
    try {
      const project = await loadFromNestgate(neuralApi, safeName);
      if (project) {
        res.json(project);
        return;
      }
    } catch {
      // FS fallback
    }
    try {
      const filePath = join(projectsDir, `${safeName}.json`);
      const data = await readFile(filePath, 'utf-8');
      res.json(JSON.parse(data) as ProjectFile);
    } catch (err: unknown) {
      if (err instanceof Error && 'code' in err && err.code === 'ENOENT') {
        res.status(404).json({ error: 'Project not found' } satisfies ErrorResponse);
        return;
      }
      res.status(500).json({ error: 'Failed to load project' } satisfies ErrorResponse);
    }
  });

  app.post(`${PROJECTS_PATH}/:name`, async (req: Request<{ name: string }>, res: Response) => {
    try {
      const body: unknown = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res
          .status(400)
          .json({ error: 'Invalid project — must include name, savedAt, and layers' } satisfies ErrorResponse);
        return;
      }
      const rec = body as Record<string, unknown>;
      if (typeof rec['name'] !== 'string' || typeof rec['savedAt'] !== 'string' || typeof rec['layers'] !== 'object') {
        res
          .status(400)
          .json({ error: 'Invalid project — must include name, savedAt, and layers' } satisfies ErrorResponse);
        return;
      }
      const project = body as ProjectFile;
      const safeName = sanitizeProjectName(req.params.name ?? '');

      try {
        const nestgate = await neuralApi.call('footprint.save', {
          project_id: safeName,
          name: project.name,
          content_base64: projectToBase64(project),
          message: `footPrint save ${project.savedAt}`,
          metadata: { source: 'footprint-express', nestgate_primary: true },
        });
        res.json({ saved: safeName, nestgate } satisfies SaveResponse);
        return;
      } catch (e) {
        // nestGate down — last-resort FS
        const filePath = join(projectsDir, `${safeName}.json`);
        await writeFile(filePath, JSON.stringify(project, null, 2), 'utf-8');
        res.json({
          saved: safeName,
          nestgate: { error: e instanceof Error ? e.message : String(e), fs_fallback: true },
        } satisfies SaveResponse);
      }
    } catch {
      res.status(500).json({ error: 'Failed to save project' } satisfies ErrorResponse);
    }
  });

  app.delete(`${PROJECTS_PATH}/:name`, async (req: Request<{ name: string }>, res: Response) => {
    const safeName = sanitizeProjectName(req.params.name ?? '');
    let nestOk = false;
    try {
      await neuralApi.call('footprint.delete', { project_id: safeName });
      nestOk = true;
    } catch {
      // try FS
    }
    try {
      await unlink(join(projectsDir, `${safeName}.json`));
      res.json({ deleted: safeName } satisfies DeleteResponse);
    } catch (err: unknown) {
      if (nestOk) {
        res.json({ deleted: safeName } satisfies DeleteResponse);
        return;
      }
      if (err instanceof Error && 'code' in err && err.code === 'ENOENT') {
        res.status(404).json({ error: 'Project not found' } satisfies ErrorResponse);
        return;
      }
      res.status(500).json({ error: 'Failed to delete project' } satisfies ErrorResponse);
    }
  });
}
