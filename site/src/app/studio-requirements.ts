import type { CompositionService } from '@/app/studio-service';
import type { UserData, UserPorts } from '@/app/user-data';

/**
 * What a program on the Studio facade needs: the facade itself and the repositories of the signed-in user.
 */
export type StudioRequirements = CompositionService | UserPorts;

/**
 * The application services an inbound request runs on: the global facade and the request's repository opener.
 */
export type RequestServices = CompositionService | UserData;
