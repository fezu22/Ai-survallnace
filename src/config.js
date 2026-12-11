/**
 * Build configuration.
 *
 * API_BASE_URL set karne ke do tarike:
 *   1. .env file mein likh do (react-native-dotenv install karo):
 *        API_BASE_URL=https://your-server.com
 *   2. Ya seedha yahan hardcode karo (staging/prod ke liye alag builds):
 *        export const API_BASE_URL = 'https://your-server.com';
 *
 * USE_MOCK=true karo jab backend chal nahin raha ho (offline testing).
 */

export const USE_MOCK = false;

// Staging/production server URL — trailing slash mat lagao
export const API_BASE_URL = process.env.API_BASE_URL || '';
