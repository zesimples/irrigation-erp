export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  meta?: Record<string, unknown>;
}

export interface EmailProvider {
  readonly kind: 'local' | 'smtp';
  send(input: SendEmailInput): Promise<void>;
}
