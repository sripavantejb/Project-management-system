import { http } from './client'
import type { BoqItem, Quotation } from '../types/ops'
import { compressImageAsset } from '../lib/compressImage'

export interface CreateQuotationPayload {
  title: string
  projectId?: string
  leadId?: string
  versionLabel?: string
  boqType?: 'residential' | 'commercial' | 'general'
  items?: BoqItem[]
  gstPercent?: number
  discount?: number
  seedCatalog?: boolean
}

export const boqApi = {
  list: (params?: { projectId?: string; leadId?: string }) =>
    http.get<{ success: true; quotations: Quotation[] }>('/quotations', { params }).then((r) => r.data.quotations),

  get: (id: string) =>
    http.get<{ success: true; quotation: Quotation }>(`/quotations/${id}`).then((r) => r.data.quotation),

  create: (payload: CreateQuotationPayload) =>
    http.post<{ success: true; quotation: Quotation }>('/quotations', payload).then((r) => r.data.quotation),

  duplicate: (id: string) =>
    http.post<{ success: true; quotation: Quotation }>(`/quotations/${id}/duplicate`).then((r) => r.data.quotation),

  update: (id: string, payload: Partial<Quotation>) =>
    http.patch<{ success: true; quotation: Quotation }>(`/quotations/${id}`, payload).then((r) => r.data.quotation),

  remove: (id: string) => http.delete<{ success: true }>(`/quotations/${id}`).then((r) => r.data),

  /**
   * Reopen an approved BOQ for editing. The server keeps a frozen approved
   * copy on the same project, so history still shows what was signed off.
   */
  unlock: (id: string, versionLabel?: string) =>
    http
      .post<{ success: true; quotation: Quotation; archive: Quotation; message: string }>(
        `/quotations/${id}/unlock`,
        versionLabel ? { versionLabel } : {},
      )
      .then((r) => r.data),

  catalog: (boqType: 'residential' | 'commercial') =>
    http
      .get<{ success: true; items: BoqItem[]; meta?: Record<string, unknown>; template?: unknown; count?: number }>(
        `/boq-catalog/${boqType}`,
      )
      .then((r) => r.data),

  measurementCatalog: (boqType: 'residential' | 'commercial', spaces?: string) =>
    http
      .get<{ success: true; catalog: import('../types/ops').MeasurementCatalog }>(
        `/measurement-catalog/${boqType}`,
        { params: spaces ? { spaces } : undefined },
      )
      .then((r) => r.data.catalog),

  materialCatalog: (params?: { q?: string; family?: string; boqType?: string }) =>
    http
      .get<{ success: true; items: import('../types/ops').MaterialCatalogItem[] }>('/material-catalog', { params })
      .then((r) => r.data.items),

  materialTemplate: (boqType: 'residential' | 'commercial') =>
    http
      .get<{ success: true; template: unknown }>(`/material-catalog/template/${boqType}`)
      .then((r) => r.data.template),

  uploadImage: async (file: { uri: string; name: string; mimeType?: string }) => {
    const asset = await compressImageAsset(file)
    const form = new FormData()
    form.append('file', { uri: asset.uri, name: asset.name, type: asset.mimeType || 'image/jpeg' } as unknown as Blob)
    return http
      .post<{ success: true; url: string; name: string; mime: string }>('/quotations/upload-image', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },
}
