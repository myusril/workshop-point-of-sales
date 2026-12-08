import { asc, eq } from "drizzle-orm";
import type {
  CreateServiceInput,
  ServiceCatalogueItem,
  UpdateServiceInput,
} from "@workshop/contracts";
import { canManageServiceCatalogue, canReadServiceCatalogue, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, serviceCatalogue } from "../db/schema";
import { ApiError, forbidden, notFound } from "../errors";
import { isPostgresError } from "./postgres";

const serviceColumns = {
  id: serviceCatalogue.id,
  name: serviceCatalogue.name,
  defaultPrice: serviceCatalogue.defaultPrice,
  isActive: serviceCatalogue.isActive,
  sortOrder: serviceCatalogue.sortOrder,
  createdAt: serviceCatalogue.createdAt,
  updatedAt: serviceCatalogue.updatedAt,
};

type ServiceRow = {
  id: string;
  name: string;
  defaultPrice: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

function toServiceItem(row: ServiceRow): ServiceCatalogueItem {
  return {
    id: row.id,
    name: row.name,
    defaultPrice: row.defaultPrice,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serviceNameConflict(): ApiError {
  return new ApiError(409, "SERVICE_NAME_TAKEN", "A service with that name already exists", {
    field: "name",
  });
}

function requireManage(actor: Actor): void {
  if (!canManageServiceCatalogue(actor)) throw forbidden("SERVICE_MANAGE_FORBIDDEN");
}

async function findServiceIdByName(name: string): Promise<string | undefined> {
  const [row] = await getDb()
    .select({ id: serviceCatalogue.id })
    .from(serviceCatalogue)
    .where(eq(serviceCatalogue.name, name))
    .limit(1);
  return row?.id;
}

async function getServiceRow(serviceId: string): Promise<ServiceRow> {
  const [row] = await getDb()
    .select(serviceColumns)
    .from(serviceCatalogue)
    .where(eq(serviceCatalogue.id, serviceId))
    .limit(1);
  if (!row) throw notFound("SERVICE_NOT_FOUND");
  return row;
}

/** Active catalogue for the POS; bounded and ordered for the cashier surface. */
export async function listActiveServices(
  actor: Actor,
  outletId: string,
): Promise<ServiceCatalogueItem[]> {
  if (!canReadServiceCatalogue(actor, outletId)) throw forbidden("SERVICE_READ_FORBIDDEN");
  const rows = await getDb()
    .select(serviceColumns)
    .from(serviceCatalogue)
    .where(eq(serviceCatalogue.isActive, true))
    .orderBy(asc(serviceCatalogue.sortOrder), asc(serviceCatalogue.name), asc(serviceCatalogue.id))
    .limit(200);
  return rows.map(toServiceItem);
}

/** Administrative list for settings; includes inactive rows. */
export async function listServicesForSettings(actor: Actor): Promise<ServiceCatalogueItem[]> {
  requireManage(actor);
  const rows = await getDb()
    .select(serviceColumns)
    .from(serviceCatalogue)
    .orderBy(asc(serviceCatalogue.sortOrder), asc(serviceCatalogue.name), asc(serviceCatalogue.id))
    .limit(500);
  return rows.map(toServiceItem);
}

export async function createService(
  actor: Actor,
  input: CreateServiceInput,
): Promise<ServiceCatalogueItem> {
  requireManage(actor);
  const name = input.name.trim();
  const existingId = await findServiceIdByName(name);
  if (existingId) throw serviceNameConflict();

  try {
    return await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(serviceCatalogue)
        .values({
          name,
          defaultPrice: input.defaultPrice,
          isActive: input.isActive ?? true,
          sortOrder: input.sortOrder ?? 0,
        })
        .returning(serviceColumns);
      if (!row) throw new Error("Service catalogue insert returned no row");
      await tx.insert(auditEvents).values({
        outletId: null,
        actorUserId: actor.userId,
        action: "service.create",
        entityType: "service_catalogue",
        entityId: row.id,
        metadata: {
          name: row.name,
          defaultPrice: row.defaultPrice,
          sortOrder: row.sortOrder,
        },
      });
      return toServiceItem(row);
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findServiceIdByName(name);
      if (raceId) throw serviceNameConflict();
    }
    throw error;
  }
}

export async function updateService(
  actor: Actor,
  serviceId: string,
  input: UpdateServiceInput,
): Promise<ServiceCatalogueItem> {
  requireManage(actor);
  const current = await getServiceRow(serviceId);
  const name = input.name === undefined ? current.name : input.name.trim();
  if (name !== current.name) {
    const existingId = await findServiceIdByName(name);
    if (existingId && existingId !== serviceId) throw serviceNameConflict();
  }

  const changedFields: string[] = [];
  if (name !== current.name) changedFields.push("name");
  if (input.defaultPrice !== undefined && input.defaultPrice !== current.defaultPrice) {
    changedFields.push("defaultPrice");
  }
  if (input.sortOrder !== undefined && input.sortOrder !== current.sortOrder) {
    changedFields.push("sortOrder");
  }
  const isActive = input.isActive ?? current.isActive;
  if (isActive !== current.isActive) changedFields.push("isActive");

  const nextSortOrder = input.sortOrder ?? current.sortOrder;
  const priceChanged =
    input.defaultPrice !== undefined && input.defaultPrice !== current.defaultPrice;
  const labelChanged = name !== current.name || nextSortOrder !== current.sortOrder;
  if (changedFields.length === 0) return toServiceItem(current);

  try {
    return await getDb().transaction(async (tx) => {
      const [row] = await tx
        .update(serviceCatalogue)
        .set({
          ...(input.name === undefined ? {} : { name }),
          ...(input.defaultPrice === undefined ? {} : { defaultPrice: input.defaultPrice }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          updatedAt: new Date(),
        })
        .where(eq(serviceCatalogue.id, serviceId))
        .returning(serviceColumns);
      if (!row) throw notFound("SERVICE_NOT_FOUND");

      const audits: (typeof auditEvents.$inferInsert)[] = [];
      if (priceChanged && input.defaultPrice !== undefined) {
        audits.push({
          outletId: null,
          actorUserId: actor.userId,
          action: "service.price_change",
          entityType: "service_catalogue",
          entityId: serviceId,
          metadata: { from: current.defaultPrice, to: input.defaultPrice },
        });
      }
      if (labelChanged) {
        audits.push({
          outletId: null,
          actorUserId: actor.userId,
          action: "service.update",
          entityType: "service_catalogue",
          entityId: serviceId,
          metadata: { changedFields, name: row.name, sortOrder: row.sortOrder },
        });
      }
      if (isActive !== current.isActive) {
        audits.push({
          outletId: null,
          actorUserId: actor.userId,
          action: isActive ? "service.activate" : "service.deactivate",
          entityType: "service_catalogue",
          entityId: serviceId,
          metadata: { name: row.name },
        });
      }
      if (audits.length > 0) await tx.insert(auditEvents).values(audits);
      return toServiceItem(row);
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findServiceIdByName(name);
      if (raceId) throw serviceNameConflict();
    }
    throw error;
  }
}

export async function setServiceActive(
  actor: Actor,
  serviceId: string,
  isActive: boolean,
): Promise<ServiceCatalogueItem> {
  requireManage(actor);
  const current = await getServiceRow(serviceId);
  if (current.isActive === isActive) return toServiceItem(current);

  return await getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(serviceCatalogue)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(serviceCatalogue.id, serviceId))
      .returning(serviceColumns);
    if (!row) throw notFound("SERVICE_NOT_FOUND");
    await tx.insert(auditEvents).values({
      outletId: null,
      actorUserId: actor.userId,
      action: isActive ? "service.activate" : "service.deactivate",
      entityType: "service_catalogue",
      entityId: serviceId,
      metadata: { name: row.name },
    });
    return toServiceItem(row);
  });
}
