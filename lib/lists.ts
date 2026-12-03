import { promises as fs } from "fs";
import path from "path";
import { isRoutingList, parseCsv, parseCustomers, parseRouting } from "./csv";
import type { Lists } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");

/**
 * The routing list and customer list: the defaults in /data, or CSV text the coordinator
 * uploaded in the browser (sent along with each request, never written to disk).
 */
export async function resolveLists(opts: { routingCsv?: string | null; customerCsv?: string | null } = {}): Promise<Lists> {
  const routingText = opts.routingCsv?.trim() || (await fs.readFile(path.join(DATA_DIR, "routing_list.csv"), "utf8"));
  const customerText = opts.customerCsv?.trim() || (await fs.readFile(path.join(DATA_DIR, "customers.csv"), "utf8"));

  const routingRows = parseCsv(routingText);
  if (!isRoutingList(routingRows)) {
    throw new Error("That file is not a routing list: it needs a 'category' column and a 'team' column.");
  }
  const customerRows = parseCsv(customerText);
  if (isRoutingList(customerRows)) {
    throw new Error("The customer list looks like a routing list (it has category and team columns).");
  }
  return {
    routes: parseRouting(routingRows),
    customers: parseCustomers(customerRows),
    source: {
      routing: opts.routingCsv?.trim() ? "uploaded" : "data/routing_list.csv",
      customers: opts.customerCsv?.trim() ? "uploaded" : "data/customers.csv",
    },
  };
}
