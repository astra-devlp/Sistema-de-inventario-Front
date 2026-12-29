import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import { FolderContent, FolderKey } from './data-export';

/** Solo el Administrador. */
@Injectable({ providedIn: 'root' })
export class DataExportApi {
  private readonly http = inject(HttpClient);

  contents(): Observable<FolderContent[]> {
    return this.http.get<FolderContent[]>(`${API_URL}/export/contents`);
  }

  download(folders: FolderKey[]): Observable<Blob> {
    const params = new HttpParams({ fromObject: { group: folders } });
    return this.http.get(`${API_URL}/export`, { params, responseType: 'blob' });
  }
}
