import assert from 'node:assert/strict';
import ts from 'typescript';

export const resourceScriptId = '39edec81-94c7-4e46-9b2c-e98ccec7c1b4';

// Read the SAME persisted archive shipped in the card, never a rebuilt source UI.
// Disabled scripts/folders still carry data; reading it must not enable or execute them.
export function readPackedResources(card) {
  const data = 'data' in card ? card.data : card;
  const scripts = data.extensions.tavern_helper.scripts.flatMap(entry => entry.type === 'folder' ? entry.scripts : [entry]);
  const owners = scripts.filter(entry => entry.id === resourceScriptId);
  assert.equal(owners.length, 1, 'Expected exactly one persisted card resource owner');
  const resources = owners[0].data.starfall_resources;
  assert.equal(typeof resources, 'object', 'Missing persisted card resource archive');
  assert.equal(typeof resources.bottom, 'string', 'Missing packed status HTML in resource archive');
  return resources;
}

export function readPackedBottom(card) {
  return readPackedResources(card).bottom;
}

// These tests intentionally exclude the main renderer. P3's shared factories are
// hoisted at SCRIPT scope, so carry their exact declarations past the test suffix
// (which closes the UI callback), not inside that callback's lexical environment.
export function packedBottomPrelude(source, suffix) {
  const file = ts.createSourceFile('packed-bottom.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.equal(file.parseDiagnostics.length, 0, 'Packed status script must parse before selecting a test section');
  const declarations = file.statements.filter(statement => ts.isFunctionDeclaration(statement) && statement.name.text.startsWith('__xingyun_inline_'));
  const prelude = source.split('  // ---------- 总渲染 ----------')[0];
  return prelude + suffix + '\n' + declarations.map(statement => statement.getText(file)).join('\n');
}
