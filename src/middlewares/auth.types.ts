import type { UserRole, UserStatus } from "../modules/user/user.interface.js";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified: boolean;
  status: UserStatus;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}