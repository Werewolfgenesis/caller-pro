import { AuthContext } from '../../auth/auth-context.interface';

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthContext;
    }
  }
}

export {};
