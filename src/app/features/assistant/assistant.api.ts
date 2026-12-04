import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import type { AssistantMessage } from './assistant.model';

export type { AssistantMessage } from './assistant.model';

@Injectable({ providedIn: 'root' })
export class AssistantApi {
  private readonly http = inject(HttpClient);

  chat(messages: AssistantMessage[]): Observable<{ reply: string }> {
    return this.http.post<{ reply: string }>(`${API_URL}/assistant/chat`, { messages });
  }
}
