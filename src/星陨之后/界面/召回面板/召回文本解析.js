function parseUserInput(content){var match=content.match(/<本轮用户输入>([\s\S]*?)<\/本轮用户输入>/);if(match)return match[1].replace(/^\s+|\s+$/g,'');var cut=content.search(/以上是用户本轮输入|以下是用户本轮输入/);return (cut>=0?content.slice(0,cut):content).replace(/^\s+|\s+$/g,'');}
function parseRecallContent(content){var match=content.match(/<recall>([\s\S]*?)<\/recall>/);return match?match[1].replace(/^\s+|\s+$/g,''):'';}
function parseSupplementContent(content){var match=content.match(/<supplement>([\s\S]*?)<\/supplement>/);return match?match[1].replace(/^\s+|\s+$/g,''):'';}
var rawUserInput=parseUserInput(rawContent);var rawAmList=parseRecallContent(rawContent);var rawSupplement=parseSupplementContent(rawContent);
