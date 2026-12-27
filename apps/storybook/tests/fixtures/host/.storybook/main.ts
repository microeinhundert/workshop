import { defineHostMain } from '#src/app/main.ts';

export default await defineHostMain(`${import.meta.dirname}/../../repository`, import.meta.dirname);
