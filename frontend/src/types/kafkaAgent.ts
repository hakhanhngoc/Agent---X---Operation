// Types cho Kafka Health Agent.

export type KafkaOverallStatus = "HEALTHY" | "WARNING" | "CRITICAL" | "UNREACHABLE";
export type KafkaSeverity = "INFO" | "WARNING" | "CRITICAL";

export interface KafkaIssue {
  severity: KafkaSeverity;
  category: string;
  title: string;
  message: string;
}

export interface KafkaBroker {
  node_id: number;
  host: string;
  port: number;
  rack: string | null;
  reachable: boolean;
}

export interface KafkaPartition {
  partition: number;
  leader: number | null;
  replicas: number[];
  isr: number[];
  under_replicated: boolean;
  offline: boolean;
}

export interface KafkaTopic {
  name: string;
  partition_count: number;
  replication_factor: number;
  internal: boolean;
  partitions: KafkaPartition[];
  under_replicated: number;
  offline: number;
}

export interface KafkaConsumerGroupLag {
  group_id: string;
  state: string | null;
  members: number;
  total_lag: number;
  max_lag: number;
  topics: string[];
  per_partition: Array<{
    topic: string;
    partition: number;
    committed: number | null;
    end: number;
    lag: number;
  }>;
}

export interface KafkaHealthReport {
  id: string;
  ci_id: number;
  ci_code: string;
  ci_name: string;
  checked_at: string;
  duration_ms: number;
  overall_status: KafkaOverallStatus;
  health_score: number;
  cluster_id: string | null;
  controller_id: number | null;
  brokers: KafkaBroker[];
  topics: KafkaTopic[];
  consumer_groups: KafkaConsumerGroupLag[];
  issues: KafkaIssue[];
  summary: Record<string, unknown>;
}

export interface KafkaHistoryItem {
  id: string;
  ci_id: number;
  ci_code: string;
  ci_name: string;
  overall_status: KafkaOverallStatus;
  health_score: number;
  checked_at: string;
  duration_ms: number;
  broker_count: number;
  topic_count: number;
  consumer_group_count: number;
  max_lag: number;
  offline_partitions: number;
  issue_count: number;
}

export interface KafkaAgentServiceHealth {
  status: "ok";
  history_count: number;
}

export interface KafkaCheckResponse {
  history_id: string;
  report: KafkaHealthReport;
}
