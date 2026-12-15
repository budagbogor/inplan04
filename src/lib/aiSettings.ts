// AI Settings Management for SumoPod, OpenRouter, and Gemini
export type AIProvider = 'SumoPod' | 'OpenRouter' | 'Gemini';

export interface AISettings {
  provider: AIProvider | string;
  model: string;
  apiKey: string;
}

export const SUMOPOD_BASE_URL = 'https://ai.sumopod.com/v1';
export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

export const SUMOPOD_MODELS = [
  { id: 'gpt-5.4-mini', name: 'GPT-5.4 Mini (Cost-Effective)', provider: 'OpenAI' },
  { id: 'gpt-5.5', name: 'GPT-5.5 (High Intelligence)', provider: 'OpenAI' },
  { id: 'claude-haiku-5.5', name: 'Claude Haiku 5.5', provider: 'Anthropic' },
  { id: 'claude-sonnet-5.5', name: 'Claude Sonnet 5.5', provider: 'Anthropic' },
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', provider: 'DeepSeek' },
  { id: 'gemini/gemini-3.8-flash', name: 'Gemini 3.8 Flash', provider: 'Google' },
  { id: 'gemini/gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', provider: 'Google' },
];

export const OPENROUTER_FREE_MODELS = [
  { id: 'openrouter/free', name: 'Auto Switch (Free Models Router)', provider: 'OpenRouter' },
  { id: 'google/gemma-4-31b-it:free', name: 'Gemma 4 31B (Free)', provider: 'Google' },
  { id: 'google/gemma-4-26b-a4b-it:free', name: 'Gemma 4 26B A4B (Free)', provider: 'Google' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra 550B (Free)', provider: 'NVIDIA' },
  { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning (Free)', provider: 'NVIDIA' },
  { id: 'z-ai/glm-5.3:free', name: 'GLM 5.3 (Free)', provider: 'Z.ai' },
  { id: 'meta/muse-ember-1.1:free', name: 'Meta Muse Ember 1.1 (Free)', provider: 'Meta' },
];

export const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', provider: 'Google' },
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', provider: 'Google' },
  { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro Preview', provider: 'Google' },
  { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', provider: 'Google' },
];

export function getModelsForProvider(provider: string) {
  if (provider === 'OpenRouter') return OPENROUTER_FREE_MODELS;
  if (provider === 'Gemini') return GEMINI_MODELS;
  return SUMOPOD_MODELS;
}

export function getDefaultModelForProvider(provider: string): string {
  return getModelsForProvider(provider)[0].id;
}

const STORAGE_KEY = 'mobeng_ai_settings';

export function getAISettings(): AISettings {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      // Fallback for older format if provider field is missing
      if (!parsed.provider) {
        parsed.provider = 'SumoPod';
      }
      const validModels = getModelsForProvider(parsed.provider);
      if (!parsed.model || !validModels.some(m => m.id === parsed.model)) {
        parsed.model = validModels[0].id;
      }
      return parsed;
    } catch (e) {
      console.error('Failed to parse AI settings', e);
    }
  }
  return {
    provider: 'SumoPod',
    model: getDefaultModelForProvider('SumoPod'),
    apiKey: '',
  };
}

export function saveAISettings(settings: AISettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
