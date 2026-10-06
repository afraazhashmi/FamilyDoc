// Groq retires models fairly often — when extraction starts failing with
// "The model ... does not exist", check https://api.groq.com/openai/v1/models
// for what is currently served and update these two constants.
//
// TEXT_MODEL is not a reasoning model in practice and returns JSON directly.
// VISION_MODEL is, and spends its whole output budget on reasoning tokens
// unless reasoning is turned off — which surfaces as a confusing
// `json_validate_failed` error with an empty `failed_generation`.
export const TEXT_MODEL = 'openai/gpt-oss-120b'
export const VISION_MODEL = 'qwen/qwen3.8-27b'
