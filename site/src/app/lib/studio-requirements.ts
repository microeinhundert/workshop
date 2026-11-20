import type { StudioService } from '@/app/lib/studio-service';
import type { UserData, UserPorts } from '@/app/lib/user-data';

/**
 * What a program on the Studio facade needs: the facade itself and the repositories of the signed-in user.
 */
export type StudioRequirements = StudioService | UserPorts;

/**
 * The application services an inbound request runs on: the global facade and the request's repository opener.
 */
export type RequestServices = StudioService | UserData;
