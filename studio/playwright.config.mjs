import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests',testMatch:'generated.spec.mjs',workers:1,retries:0,timeout:15000,reporter:[['json',{outputFile:process.env.STUDIO_REPORT}]]});
