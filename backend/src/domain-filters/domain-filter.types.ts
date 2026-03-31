export type DomainOperator =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'in'
  | 'gte'
  | 'lte'
  | 'gt'
  | 'lt'
  | 'isNull';

export interface DomainRuleNode {
  field: string;
  operator: DomainOperator;
  value?: unknown;
}

export interface DomainGroupNode {
  op: 'and' | 'or';
  nodes: DomainNode[];
}

export type DomainNode = DomainRuleNode | DomainGroupNode;

export interface EntityDomainSpec {
  fields: Record<string, { type: 'string' | 'number' | 'date' | 'enum' | 'uuid' }>;
  allowedOperators: DomainOperator[];
}
