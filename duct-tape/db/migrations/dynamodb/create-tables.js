/**
 * DynamoDB Table Provisioning Script
 * Run once to create tables. Idempotent — skips if tables exist.
 * 
 * Usage: node create-tables.js
 * 
 * Environment:
 *   AWS_REGION          (default: us-east-1)
 *   AWS_ENDPOINT_URL    (for local DynamoDB, e.g. http://localhost:8000)
 */

const { DynamoDBClient, CreateTableCommand, DescribeTableCommand } = require('@aws-sdk/client-dynamodb');
const schema = require('./schema.json');

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-east-1',
  ...(process.env.AWS_ENDPOINT_URL && { endpoint: process.env.AWS_ENDPOINT_URL }),
});

async function tableExists(tableName) {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch (err) {
    if (err.name === 'ResourceNotFoundException') return false;
    throw err;
  }
}

function buildCreateTableInput(tableConfig) {
  const attributeDefinitions = [];
  const keySchema = [];

  // Partition key
  const pk = tableConfig.keySchema.partitionKey;
  keySchema.push({ AttributeName: pk.name, KeyType: 'HASH' });
  attributeDefinitions.push({ AttributeName: pk.name, AttributeType: pk.type });

  // Sort key (if any)
  if (tableConfig.keySchema.sortKey) {
    const sk = tableConfig.keySchema.sortKey;
    keySchema.push({ AttributeName: sk.name, KeyType: 'RANGE' });
    attributeDefinitions.push({ AttributeName: sk.name, AttributeType: sk.type });
  }

  // GSIs
  const gsis = (tableConfig.globalSecondaryIndexes || []).map(gsi => {
    const gsiKeySchema = [{ AttributeName: gsi.partitionKey.name, KeyType: 'HASH' }];
    if (!attributeDefinitions.find(a => a.AttributeName === gsi.partitionKey.name)) {
      attributeDefinitions.push({ AttributeName: gsi.partitionKey.name, AttributeType: gsi.partitionKey.type });
    }
    if (gsi.sortKey) {
      gsiKeySchema.push({ AttributeName: gsi.sortKey.name, KeyType: 'RANGE' });
      if (!attributeDefinitions.find(a => a.AttributeName === gsi.sortKey.name)) {
        attributeDefinitions.push({ AttributeName: gsi.sortKey.name, AttributeType: gsi.sortKey.type });
      }
    }
    return {
      IndexName: gsi.indexName,
      KeySchema: gsiKeySchema,
      Projection: { ProjectionType: gsi.projection || 'ALL' },
    };
  });

  const input = {
    TableName: tableConfig.tableName,
    AttributeDefinitions: attributeDefinitions,
    KeySchema: keySchema,
    BillingMode: tableConfig.billingMode || 'PAY_PER_REQUEST',
  };

  if (gsis.length > 0) {
    input.GlobalSecondaryIndexes = gsis;
  }

  return input;
}

async function main() {
  console.log('DynamoDB Table Provisioning\n');

  for (const [key, tableConfig] of Object.entries(schema.tables)) {
    const exists = await tableExists(tableConfig.tableName);
    if (exists) {
      console.log(`  ✓ ${tableConfig.tableName} — already exists, skipping`);
      continue;
    }

    const input = buildCreateTableInput(tableConfig);
    await client.send(new CreateTableCommand(input));
    console.log(`  ✓ ${tableConfig.tableName} — created`);

    // Note: TTL must be enabled separately after table is ACTIVE
    if (tableConfig.ttlAttribute) {
      console.log(`    → TTL attribute: ${tableConfig.ttlAttribute} (enable via console or UpdateTimeToLive API)`);
    }
  }

  console.log('\n✓ Done.');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
