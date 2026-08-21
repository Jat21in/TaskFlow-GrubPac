import { Router } from 'express';
import authRoutes from './auth.routes';
import projectRoutes from './project.routes';
import taskRoutes from './task.routes';
import jobRoutes from './job.routes';

const router = Router();

// Health check endpoint
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'taskflow-backend',
  });
});

router.use(authRoutes);  
router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/jobs', jobRoutes);

export default router;