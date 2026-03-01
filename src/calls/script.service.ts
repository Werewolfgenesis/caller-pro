import { Injectable, InternalServerErrorException } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CallState, ObjectionType } from './call-types';

interface ScriptConfig {
  states: Record<CallState, { variants: string[] }>;
  objections: Record<ObjectionType, { variants: string[] }>;
  confirm_twice: {
    first: string[];
    second: string[];
  };
}

@Injectable()
export class ScriptService {
  private readonly script: ScriptConfig;

  constructor() {
    const scriptPath = path.join(
      process.cwd(),
      'src',
      'script',
      'bg_referral_script.json',
    );
    try {
      const content = fs.readFileSync(scriptPath, 'utf8');
      this.script = JSON.parse(content) as ScriptConfig;
    } catch (error) {
      throw new InternalServerErrorException(
        `Unable to load script file at ${scriptPath}: ${(error as Error).message}`,
      );
    }
  }

  getStateVariant(state: CallState, seed: number): string {
    const variants = this.script.states[state]?.variants;
    if (!variants || variants.length === 0) {
      return '';
    }
    return variants[seed % variants.length] ?? variants[0];
  }

  getObjectionVariant(objection: ObjectionType, seed: number): string {
    const variants = this.script.objections[objection]?.variants;
    if (!variants || variants.length === 0) {
      return this.script.objections[ObjectionType.OTHER].variants[0];
    }
    return variants[seed % variants.length] ?? variants[0];
  }

  getConfirmVariant(isSecond: boolean, seed: number): string {
    const variants = isSecond
      ? this.script.confirm_twice.second
      : this.script.confirm_twice.first;
    return variants[seed % variants.length] ?? variants[0];
  }
}
