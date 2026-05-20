export type WidgetType =
  | "KPI_CARD" | "COUNT_BY_DIMENSION" | "EXPIRING_LIST"
  | "INCIDENT_LIST" | "RECENT_ACTIVITY" | "TEXT_BLOCK";

export interface Widget {
  id: number;
  dashboardId: number;
  widgetType: WidgetType;
  title: string;
  position: number;
  cols: number;
  rows: number;
  config: Record<string, unknown>;
}

export interface Dashboard {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isShared: boolean;
  ownerId: number | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  widgets: Widget[];
}

export interface WidgetRequest {
  id?: number;
  widgetType: WidgetType;
  title: string;
  position?: number;
  cols?: number;
  rows?: number;
  config?: Record<string, unknown>;
}

export interface DashboardRequest {
  code: string;
  name: string;
  description?: string;
  shared?: boolean;
  sortOrder?: number;
  widgets?: WidgetRequest[];
}
