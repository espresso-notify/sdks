import { planEntitlementsLink } from '../../src/bare/ios/pbxproj/entitlements-edit';
import { rnFixture, RN_IOS_FOUR } from '../helpers/rn';

const FILE = 'ios/HelloWorld.xcodeproj/project.pbxproj';
const ENTITLEMENTS = 'HelloWorld/HelloWorld.entitlements';

/** The project as `expo prebuild` writes it: both configurations set CODE_SIGN_ENTITLEMENTS, and the file is not listed in the project. */
function prebuilt(version: (typeof RN_IOS_FOUR)[number]): string {
  return rnFixture(version, FILE).replace(/^(\s*)INFOPLIST_FILE = HelloWorld\/Info\.plist;\n/gm, (line, indent: string) => `${line}${indent}CODE_SIGN_ENTITLEMENTS = ${ENTITLEMENTS};\n`);
}

describe.each(RN_IOS_FOUR)('a project whose configurations already point at the entitlements file, template %s (SW2-04.9)', (version) => {
  it('changes nothing: the setting was not the wizard\'s, so --undo could not tell it from its own', () => {
    const text = prebuilt(version);
    expect(text.match(/CODE_SIGN_ENTITLEMENTS/g)).toHaveLength(2);
    const result = planEntitlementsLink(text, 'HelloWorld', FILE);
    expect(result.kind).toBe('already');
    if (result.kind !== 'already') return;
    expect(result.entitlements).toBe(ENTITLEMENTS);
    expect(result.existing).toBe(true);
  });

  it('with only one configuration set the wizard still adds what is missing, with its own file reference', () => {
    const text = prebuilt(version).replace(`\t\t\t\tCODE_SIGN_ENTITLEMENTS = ${ENTITLEMENTS};\n`, '');
    const result = planEntitlementsLink(text, 'HelloWorld', FILE);
    expect(result.kind).toBe('edit');
  });
});
