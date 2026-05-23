import type { Config } from '@opencode-ai/sdk/v2';

export interface JoinRequest {
  name?: string;
  config?: Partial<Config>;
}

export interface JoinResponse {
  sandboxId: string;
  labUrl: string;
  frontendLink: string;
  expiresAt: string;
  instructions: string;
}
