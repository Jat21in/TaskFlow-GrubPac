import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { projectService } from '../services/project.service';
import { sendSuccess } from '../utils/response';

export const createProjectSchema = z.object({
  name: z.string().min(1, 'Project name is required').max(100, 'Project name is too long'),
  description: z.string().max(1000).optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().min(1, 'Project name cannot be empty').max(100).optional(),
  description: z.string().max(1000).optional(),
});

export const projectPaginationSchema = z.object({
  page: z.coerce.number().min(1).optional(),
  limit: z.coerce.number().min(1).max(100).optional(),
});

export const projectIdParamSchema = z.object({
  id: z.string().min(1, 'Project ID is required'),
});

export class ProjectController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const project = await projectService.createProject(user.orgId, user.userId, req.body);
      return sendSuccess(res, project, 201, 'Project created successfully');
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const result = await projectService.listProjects(user.orgId, req.query);
      return sendSuccess(res, result.projects, 200, undefined, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  async dashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const dashboardData = await projectService.getDashboard(user.orgId);
      return sendSuccess(res, dashboardData, 200);
    } catch (error) {
      next(error);
    }
  }

  async getOne(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const project = await projectService.getProjectById(user.orgId, req.params.id);
      return sendSuccess(res, project, 200);
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const project = await projectService.updateProject(user.orgId, req.params.id, req.body);
      return sendSuccess(res, project, 200, 'Project updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const result = await projectService.softDeleteProject(user.orgId, req.params.id);
      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }
}

export const projectController = new ProjectController();

