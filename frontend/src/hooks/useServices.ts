import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { serviceApi, serviceSpecificationApi } from "@/lib/api/services";
import type {
  ServiceCiLinkRequest,
  ServiceRelationshipRequest,
  ServiceRequest,
  ServiceSearchFilter,
  ServiceSpecificationRequest,
  ServiceTransitionRequest,
  ServiceType,
} from "@/types/service";

export const SERVICES_KEY = ["services"] as const;
export const SPECS_KEY = ["service-specifications"] as const;

// ---------------- Service instance ----------------

export function useServiceList(filter: ServiceSearchFilter, page: number, size: number, sort?: string) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "list", filter, page, size, sort],
    queryFn: () => serviceApi.list(filter, page, size, sort),
  });
}

export function useServiceDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "detail", id],
    queryFn: () => serviceApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ServiceRequest) => serviceApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: SERVICES_KEY }),
  });
}

export function useUpdateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: ServiceRequest }) => serviceApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: SERVICES_KEY }),
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => serviceApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: SERVICES_KEY }),
  });
}

// ---------------- Links ----------------

export function useServiceCis(id: number | undefined) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "cis", id],
    queryFn: () => serviceApi.listCis(id!),
    enabled: id != null,
  });
}

export function useLinkCi(serviceId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ServiceCiLinkRequest) => serviceApi.linkCi(serviceId, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...SERVICES_KEY, "cis", serviceId] }),
  });
}

export function useUnlinkCi(serviceId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linkId: number) => serviceApi.unlinkCi(serviceId, linkId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...SERVICES_KEY, "cis", serviceId] }),
  });
}

// ---------------- Tree / Children ----------------

export function useServiceTree(id: number | undefined) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "tree", id],
    queryFn: () => serviceApi.getTree(id!),
    enabled: id != null,
  });
}

export function useAddChild(parentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ServiceRelationshipRequest) => serviceApi.addChild(parentId, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...SERVICES_KEY, "tree", parentId] }),
  });
}

export function useRemoveChild(parentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (childId: number) => serviceApi.removeChild(parentId, childId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...SERVICES_KEY, "tree", parentId] }),
  });
}

// ---------------- State machine ----------------

export function useServiceNextStates(id: number | undefined) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "next-states", id],
    queryFn: () => serviceApi.nextStates(id!),
    enabled: id != null,
  });
}

export function useTransitionService(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ServiceTransitionRequest) => serviceApi.transition(id, req),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...SERVICES_KEY, "detail", id] });
      qc.invalidateQueries({ queryKey: [...SERVICES_KEY, "next-states", id] });
      qc.invalidateQueries({ queryKey: [...SERVICES_KEY, "state-history", id] });
    },
  });
}

export function useServiceStateHistory(id: number | undefined) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "state-history", id],
    queryFn: () => serviceApi.getStateHistory(id!),
    enabled: id != null,
  });
}

// ---------------- Health + SLA ----------------

export function useServiceHealth(id: number | undefined, pollMs?: number) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "health", id],
    queryFn: () => serviceApi.getHealth(id!),
    enabled: id != null,
    refetchInterval: pollMs ?? false,
  });
}

export function useServiceSlaHistory(id: number | undefined) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "sla-history", id],
    queryFn: () => serviceApi.getSlaHistory(id!),
    enabled: id != null,
  });
}

// ---------------- Services by CI (for CI detail page) ----------------

export function useServicesByCi(ciId: number | undefined) {
  return useQuery({
    queryKey: [...SERVICES_KEY, "by-ci", ciId],
    queryFn: () => serviceApi.findByCi(ciId!),
    enabled: ciId != null,
  });
}

// ---------------- Specifications ----------------

export function useServiceSpecList(q?: string, type?: ServiceType, isActive?: boolean, page = 0, size = 25, sort?: string) {
  return useQuery({
    queryKey: [...SPECS_KEY, "list", q, type, isActive, page, size, sort],
    queryFn: () => serviceSpecificationApi.list(q, type, isActive, page, size, sort),
  });
}

export function useServiceSpecsActive(type: ServiceType | undefined) {
  return useQuery({
    queryKey: [...SPECS_KEY, "active", type],
    queryFn: () => serviceSpecificationApi.listActiveByType(type!),
    enabled: type != null,
  });
}

export function useServiceSpecDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...SPECS_KEY, "detail", id],
    queryFn: () => serviceSpecificationApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateServiceSpec() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ServiceSpecificationRequest) => serviceSpecificationApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: SPECS_KEY }),
  });
}

export function useUpdateServiceSpec() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: ServiceSpecificationRequest }) => serviceSpecificationApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: SPECS_KEY }),
  });
}

export function useDeleteServiceSpec() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => serviceSpecificationApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: SPECS_KEY }),
  });
}
