import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { seedDemoDataset } from '../demo/storage.js';

const resolver = new Resolver();

resolver.define('getText', (req) => {
  console.log(req);
  return 'Hello, world!';
});

// Legt den Demo-Datensatz in Forge Storage ab (US-16).
resolver.define('seedDemoDataset', () => seedDemoDataset(kvs));

export const handler = resolver.getDefinitions();
