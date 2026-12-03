import { promises as fs } from "fs";
import path from "path";
import { isRoutingList, parseCsv, parseCustomers, parseRouting } from "./csv";
import type { Lists } from "./types";

/** Default lists: the team's sample files in ../testfiles (relative to the app folder). */
const DEFAULT_ROUTING = path.join("..", "testfiles", "routing_list_sample.csv");
const DEFAULT_CUSTOMERS = path.join("..", "testfiles", "customer_list_sample.csv");

/**
 * The routing list and customer list: the sample files in ../testfiles, or CSV text the coordinator
 * uploaded in the browser (sent along with each request, never written to disk).
 */
const readDefault = (rel: string) => fs.readFile(path.join(process.cwd(), rel), "utf8");

export async function resolveLists(opts: { routingCsv?: string | null; customerCsv?: string | null } = {}): Promise<Lists> {
  const routingText = opts.routingCsv?.trim() || (await readDefault(DEFAULT_ROUTING));
  const customerText = opts.customerCsv?.trim() || (await readDefault(DEFAULT_CUSTOMERS));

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
      routing: opts.routingCsv?.trim() ? "uploaded" : "routing_list_sample.csv",
      customers: opts.customerCsv?.trim() ? "uploaded" : "customer_list_sample.csv",
    },
  };
}
