import { DEFAULT_SETTINGS, type CoreInput } from '@tonus/core';
import { db } from '../data/db';

/** The rules' input read straight from the database, as useCoreInput sees it (tests only). */
export async function readCoreInput(): Promise<CoreInput> {
  const [meta, checkIns, weighings, pauses] = await Promise.all([
    db.meta.get('settings'),
    db.checkIns.toArray(),
    db.weighings.toArray(),
    db.pauses.toArray(),
  ]);
  if (meta?.key !== 'settings') throw new Error('no settings');
  return {
    settings: { ...DEFAULT_SETTINGS, ...meta.value },
    checkIns: checkIns.map(({ id: _id, ...c }) => c),
    weighings: weighings.map(({ id: _id, ...w }) => w),
    pauses: pauses.map(({ id: _id, ...p }) => p),
  };
}
