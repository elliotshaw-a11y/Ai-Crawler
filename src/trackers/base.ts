export interface AITracker {
  /** Human-readable platform name (e.g. "claude", "openai") */
  readonly name: string;
  /**
   * Send a prompt to the AI platform and return the text response.
   * Implementations should throw on API errors so the caller can handle retries.
   */
  query(prompt: string): Promise<string>;
}
