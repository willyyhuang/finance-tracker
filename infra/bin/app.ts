import { App } from 'aws-cdk-lib';
import { config } from '../config';
import { FinanceStack } from '../lib/stack';

if (config.adminEmail === 'you@example.com') throw new Error('Set adminEmail in infra/config.ts');
new FinanceStack(new App(), 'FinanceTracker', { env: { region: config.region } });
