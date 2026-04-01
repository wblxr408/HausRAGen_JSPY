/**
 * Convert tapRules.json (v2) → Enhanced TAP.txt (main project format)
 * Main project expects:
 *   [
 *   { applet:{ alias: NAME, trigger:[...], action:[...], ...}, python_script:{ ... } },
 *   ...
 *   ]
 */
const fs = require('fs');
const path = require('path');

const tapRulesPath = path.join(__dirname, '..', '..', '..', 'HausRAGen_version_2', 'rag', 'tapRules.json');
const outputPath = path.join(__dirname, 'dataSet', 'enhanced TAP', 'Enhanced TAP.txt');

const data = JSON.parse(fs.readFileSync(tapRulesPath, 'utf8'));
const rules = data.rules || [];

const entries = rules.map(rule => {
    const alias = rule.name;
    const description = rule.description || `自动化规则: ${alias}`;
    const platform = rule.trigger?.platform || 'state';
    const entityId = rule.trigger?.entity_id || 'binary_sensor.generic';
    const service = rule.action?.service || 'notify.notify';
    const message = rule.action?.data?.message || `执行 ${alias}`;

    // Build trigger YAML
    const triggerYaml = `  - platform: ${platform}
    entity_id: ${entityId}`;

    // Build action YAML
    const actionYaml = `  - service: ${service}
    data:
      message: "${message}"`;

    // Build python_script (simplified representation)
    const pythonScript = `def automation_${rule.id.replace(/-/g, '_')}():
    entity = hass.states.get("${entityId}")
    if entity:
        hass.services.call("${service.split('.')[0]}", "${service.split('.')[1]}", {
            "entity_id": "${entityId}",
            "message": "${message}"
        })
automation_${rule.id.replace(/-/g, '_')}()`;

    const applet = [
        'applet: {',
        `  alias: ${alias}`,
        `  description: ${description}`,
        `  trigger:`,
        triggerYaml.replace('  - ', '    '),
        `  action:`,
        actionYaml.replace('  - ', '    '),
        `  mode: automation`,
        '}'
    ].join('\n');

    const python = [
        'python_script: {',
        `  ${pythonScript.split('\n').join('\n  ')}`,
        '}'
    ].join('\n');

    return `{ ${applet},\n${python} }`;
});

const output = '[\n' + entries.join(',\n') + '\n]';
fs.writeFileSync(outputPath, output, 'utf8');
console.log(`Written ${rules.length} rules to ${outputPath}`);
console.log(`File size: ${(output.length / 1024).toFixed(1)} KB`);
