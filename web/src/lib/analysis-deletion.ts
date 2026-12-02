import { TABLE_IDS } from './data-constants.ts'

export interface TransactionalTablesClient {
  createTransaction: (params?: { ttl?: number }) => Promise<{ $id: string }>
  updateTransaction: (params: {
    transactionId: string
    commit?: boolean
    rollback?: boolean
  }) => Promise<unknown>
  deleteRow: (params: {
    databaseId: string
    tableId: string
    rowId: string
    transactionId?: string
  }) => Promise<unknown>
}

/**
 * Execute atomic deletion of an analysis and all child matches, recommendations,
 * and report rows using an Appwrite TablesDB transaction. If any operation fails,
 * the transaction is rolled back.
 */
export async function executeTransactionalAnalysisDeletion(
  tables: TransactionalTablesClient,
  databaseId: string,
  analysisId: string,
  matchIds: string[],
  recommendationIds: string[],
  reportIds: string[] = [],
): Promise<void> {
  const transaction = await tables.createTransaction()

  try {
    for (const matchId of matchIds) {
      await tables.deleteRow({
        databaseId,
        tableId: TABLE_IDS.requirementMatches,
        rowId: matchId,
        transactionId: transaction.$id,
      })
    }

    for (const recId of recommendationIds) {
      await tables.deleteRow({
        databaseId,
        tableId: TABLE_IDS.recommendations,
        rowId: recId,
        transactionId: transaction.$id,
      })
    }

    for (const reportId of reportIds) {
      await tables.deleteRow({
        databaseId,
        tableId: TABLE_IDS.reports,
        rowId: reportId,
        transactionId: transaction.$id,
      })
    }

    await tables.deleteRow({
      databaseId,
      tableId: TABLE_IDS.analyses,
      rowId: analysisId,
      transactionId: transaction.$id,
    })

    await tables.updateTransaction({
      transactionId: transaction.$id,
      commit: true,
      rollback: false,
    })
  } catch (error) {
    try {
      await tables.updateTransaction({
        transactionId: transaction.$id,
        rollback: true,
        commit: false,
      })
    } catch {
      // The transaction may already have failed to commit or expired. Preserve the original
      // error so the UI can show a safe message.
    }
    throw error
  }
}
