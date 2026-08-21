import { Router } from 'express';
import { jobController } from '../controllers/job.controller';
import { authenticateJWT } from '../middleware/auth.middleware';

const router = Router();

// Allow authenticated users to check background job statuses
router.use(authenticateJWT);

router.get('/:id', jobController.getStatus);

export default router;

