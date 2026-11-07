import { planAndroid, planIos } from '../../src/bare/native';
import { rig } from '../helpers/io';
import { rnFixture } from '../helpers/rn';

const ROOT = '/work/app';
const PBX = rnFixture('0.87.1', 'ios/HelloWorld.xcodeproj/project.pbxproj');
const DELEGATE = rnFixture('0.87.1', 'ios/HelloWorld/AppDelegate.swift');
const INFO = rnFixture('0.87.1', 'ios/HelloWorld/Info.plist');

/** The label of the file a part of the plan is about. */
const labelOf = (files: Record<string, string>, id: string): string | undefined => planIos(rig({ files }).io, ROOT, 26).parts.find((part) => part.id === id)?.label;

describe('where the native files of an app are (SW2-05.3, .6)', () => {
  it('the app name is the .xcodeproj folder, and the Info.plist, the project and the app delegate follow it', () => {
    const files = { [`${ROOT}/ios/HelloWorld.xcodeproj/project.pbxproj`]: PBX, [`${ROOT}/ios/HelloWorld/Info.plist`]: INFO, [`${ROOT}/ios/HelloWorld/AppDelegate.swift`]: DELEGATE };
    expect(labelOf(files, 'ios-pbxproj')).toBe('ios/HelloWorld.xcodeproj/project.pbxproj');
    expect(labelOf(files, 'ios-info-plist')).toBe('ios/HelloWorld/Info.plist');
    expect(labelOf(files, 'ios-appdelegate')).toBe('ios/HelloWorld/AppDelegate.swift');
  });

  it('Pods.xcodeproj is not the app', () => {
    const files = { [`${ROOT}/ios/Pods.xcodeproj/project.pbxproj`]: 'x', [`${ROOT}/ios/HelloWorld.xcodeproj/project.pbxproj`]: PBX, [`${ROOT}/ios/HelloWorld/Info.plist`]: INFO };
    expect(labelOf(files, 'ios-pbxproj')).toBe('ios/HelloWorld.xcodeproj/project.pbxproj');
  });

  it('with no .xcodeproj the name of app.json is used, and the project file is then a step', () => {
    const files = { [`${ROOT}/app.json`]: '{"name":"Shop"}', [`${ROOT}/ios/Shop/Info.plist`]: INFO };
    const parts = planIos(rig({ files }).io, ROOT, 26).parts;
    expect(parts.find((part) => part.id === 'ios-info-plist')!.label).toBe('ios/Shop/Info.plist');
    expect(parts.find((part) => part.id === 'ios-pbxproj')!.result.kind).toBe('manual');
  });

  it('with neither the project and the delegate are steps with a generic name', () => {
    const parts = planIos(rig({ files: { [`${ROOT}/ios/Podfile`]: 'x' } }).io, ROOT, 26).parts;
    expect(parts.find((part) => part.id === 'ios-pbxproj')!.result.kind).toBe('manual');
    expect(parts.find((part) => part.id === 'ios-appdelegate')!.label).toBe('ios/<App>/AppDelegate.swift');
  });

  it('AppDelegate.mm is found when there is no .swift, and .swift wins when both exist', () => {
    const base = { [`${ROOT}/ios/HelloWorld.xcodeproj/project.pbxproj`]: PBX };
    expect(labelOf({ ...base, [`${ROOT}/ios/HelloWorld/AppDelegate.mm`]: '// objc' }, 'ios-appdelegate')).toBe('ios/HelloWorld/AppDelegate.mm');
    expect(labelOf({ ...base, [`${ROOT}/ios/HelloWorld/AppDelegate.mm`]: '// objc', [`${ROOT}/ios/HelloWorld/AppDelegate.swift`]: DELEGATE }, 'ios-appdelegate')).toBe('ios/HelloWorld/AppDelegate.swift');
  });

  it('an app delegate in a folder not named like the project is found when it is the only one, and is a step when two folders have one', () => {
    const base = { [`${ROOT}/app.json`]: '{"name":"Other"}' };
    expect(labelOf({ ...base, [`${ROOT}/ios/Shop/AppDelegate.swift`]: DELEGATE }, 'ios-appdelegate')).toBe('ios/Shop/AppDelegate.swift');
    const two = planIos(rig({ files: { ...base, [`${ROOT}/ios/A/AppDelegate.swift`]: DELEGATE, [`${ROOT}/ios/B/AppDelegate.swift`]: DELEGATE } }).io, ROOT, 26).parts;
    expect(two.find((part) => part.id === 'ios-appdelegate')!.result.kind).toBe('manual');
  });

  it('the Gradle files are build.gradle, or build.gradle.kts when that is what the project has', () => {
    const groovy = planAndroid(rig({ files: { [`${ROOT}/android/build.gradle`]: rnFixture('0.87.1', 'android/build.gradle'), [`${ROOT}/android/app/build.gradle`]: rnFixture('0.87.1', 'android/app/build.gradle') } }).io, ROOT);
    expect(groovy.find((part) => part.id === 'gradle-root')!.label).toBe('android/build.gradle');
    const kotlin = planAndroid(rig({ files: { [`${ROOT}/android/build.gradle.kts`]: 'buildscript {\n  dependencies {\n  }\n}\n', [`${ROOT}/android/app/build.gradle.kts`]: 'plugins {\n  id("com.android.application")\n}\n' } }).io, ROOT);
    expect(kotlin.find((part) => part.id === 'gradle-root')!.label).toBe('android/build.gradle.kts');
    expect(kotlin.find((part) => part.id === 'gradle-app')!.label).toBe('android/app/build.gradle.kts');
  });

  it('a project with no Gradle file at all is one step for both', () => {
    const parts = planAndroid(rig({ files: { [`${ROOT}/android/settings.gradle`]: '' } }).io, ROOT);
    const gradle = parts.filter((part) => part.group === 'gradle');
    expect(gradle).toHaveLength(1);
    expect(gradle[0].result.kind).toBe('manual');
  });
});
