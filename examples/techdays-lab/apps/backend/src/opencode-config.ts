import type { Config } from '@opencode-ai/sdk/v2';

const PROXY_INJECTED_API_KEY = 'proxy-injected';
const ANTHROPIC_PROXY_BASE_URL = 'https://api.anthropic.com/v1';

export function defaultConfig(): Config {
  return {
    provider: {
      anthropic: {
        options: {
          apiKey: PROXY_INJECTED_API_KEY,
          baseURL: ANTHROPIC_PROXY_BASE_URL
        }
      }
    }
  };
}

export function buildConfig(
  participantConfig?: Partial<Config>
): Config {
  if (!participantConfig) return defaultConfig();
  return {
    ...defaultConfig(),
    ...participantConfig,
    provider: {
      ...defaultConfig().provider,
      ...participantConfig.provider
    }
  };
}
