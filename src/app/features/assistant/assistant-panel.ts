import { Component, inject, signal } from '@angular/core';
import { httpErrorMessage } from '@core/auth/auth.service';
import { Icon } from '@shared/ui/icon/icon';
import { AssistantApi } from './assistant.api';
import type { AssistantMessage } from './assistant.model';

@Component({
  selector: 'app-assistant-panel',
  imports: [Icon],
  templateUrl: './assistant-panel.html',
})
export class AssistantPanel {
  private readonly api = inject(AssistantApi);

  protected readonly open = signal(false);
  protected readonly draft = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly messages = signal<AssistantMessage[]>([]);

  protected ask(): void {
    const content = this.draft().trim();
    if (!content || this.busy()) return;
    const messages = [...this.messages(), { role: 'user' as const, content }];
    this.messages.set(messages);
    this.draft.set('');
    this.busy.set(true);
    this.error.set(null);
    this.api.chat(messages).subscribe({
      next: (body) => {
        this.messages.set([...messages, { role: 'assistant', content: body.reply }]);
        this.busy.set(false);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(httpErrorMessage(err, 'El asistente no pudo responder'));
      },
    });
  }
}
