import { Route } from '@effect/ui';

/**
 * The operator's schema-migration endpoints: running the migrations and reading their status.
 */
export const AdminRoute = Route.union({
  Migrate: Route.make('/admin/migrate'),
  Migrations: Route.make('/admin/migrations'),
});
