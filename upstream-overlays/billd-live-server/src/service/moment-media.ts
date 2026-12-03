import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { MOMENT_MEDIA_DIR } from '@/config/secret';
import { CustomError } from '@/model/customError.model';

const storagePattern = /^[0-9a-f-]{36}\.(?:jpg|mp4|webm)$/i;

function mediaRoot() {
  return path.resolve(MOMENT_MEDIA_DIR || path.join(process.cwd(), 'data', 'moments'));
}

export function momentMediaPath(storageName: string) {
  if (!storagePattern.test(storageName)) throw new CustomError('媒体不存在', 404, 404);
  const root = mediaRoot();
  const target = path.resolve(root, storageName);
  if (path.dirname(target) !== root) throw new CustomError('媒体不存在', 404, 404);
  return target;
}

export function newMomentStorageName(contentType: string) {
  const extension = contentType === 'image/jpeg' ? 'jpg' : contentType === 'video/mp4' ? 'mp4' : 'webm';
  return `${crypto.randomUUID()}.${extension}`;
}

export async function writeMomentMedia(storageName: string, bytes: Buffer) {
  const target = momentMediaPath(storageName);
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  const partial = `${target}.partial`;
  await fs.promises.rm(partial, { force: true });
  await fs.promises.writeFile(partial, bytes, { flag: 'wx', mode: 0o600 });
  await fs.promises.rename(partial, target);
}

export async function removeMomentMedia(storageName: string) {
  await fs.promises.rm(momentMediaPath(storageName), { force: true });
}

export async function statMomentMedia(storageName: string) {
  try {
    return await fs.promises.stat(momentMediaPath(storageName));
  } catch (error: any) {
    if (error?.code === 'ENOENT') throw new CustomError('媒体文件暂时不可用', 404, 404);
    throw error;
  }
}
