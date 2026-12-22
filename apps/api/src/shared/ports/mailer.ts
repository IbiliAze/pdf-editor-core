/** One email to one person. The text and the HTML say the same. */
export interface MailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/** Sends an email, or fails: whoever asked decides what that means. No answer to a request waits for one. */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
