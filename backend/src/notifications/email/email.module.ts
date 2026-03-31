import { Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { PasswordResetEmailTemplatesService } from './templates/password-reset-email-templates.service';

@Module({
  providers: [EmailService, PasswordResetEmailTemplatesService],
  exports: [EmailService, PasswordResetEmailTemplatesService],
})
export class EmailModule {}
