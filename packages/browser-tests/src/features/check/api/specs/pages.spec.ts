import { CHECK_RUN } from '#src/features/check/api/specs/check-environment.ts';
import { checkPages } from '#src/features/page-checks/api/specs/check-pages.ts';

checkPages(CHECK_RUN.pages);
