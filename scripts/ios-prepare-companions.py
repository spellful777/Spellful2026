"""Prepare manual signing on an ephemeral TestFlight runner only."""
import datetime
import json
import os
import pathlib
import plistlib
import shutil
import sys
import uuid

def prepare(directory, project, install_dir, team):
    profiles = {}
    source = project.read_text()
    for name, suffix in [('distribution', ''), ('widget', '.widgets'), ('watch', '.watchkitapp')]:
        bundle = 'com.spellful.app' + suffix
        with (directory / (name + '.plist')).open('rb') as file:
            profile = plistlib.load(file)
        entitlements = profile['Entitlements']
        if (team not in profile['TeamIdentifier']
                or entitlements.get('application-identifier') != team + '.' + bundle
                or entitlements.get('get-task-allow')
                or 'ProvisionedDevices' in profile or profile.get('ProvisionsAllDevices')
                or profile['ExpirationDate'] <= datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)):
            raise ValueError('Expected a valid distribution profile for ' + bundle)
        if name != 'watch' and 'group.com.spellful.app' not in entitlements.get('com.apple.security.application-groups', []):
            raise ValueError('Enable the Spellful App Group for ' + bundle)
        if name == 'distribution' and entitlements.get('aps-environment') != 'production':
            raise ValueError('Enable production push notifications for Spellful.')
        identifier = str(uuid.UUID(profile['UUID'])).upper()
        if identifier in profiles.values():
            raise ValueError('Each target needs its own matching profile.')
        profiles[bundle] = identifier
        anchor = 'PRODUCT_BUNDLE_IDENTIFIER = ' + bundle + ';'
        if source.count(anchor) != (4 if not suffix else 2):
            raise ValueError('Review Xcode targets before distributing this build.')
        source = source.replace(anchor, anchor + '\n\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "' + identifier + '";')
    install_dir.mkdir(parents=True, exist_ok=True)
    for name, identifier in zip(('distribution', 'widget', 'watch'), profiles.values()):
        shutil.copyfile(directory / (name + '.mobileprovision'), install_dir / (identifier + '.mobileprovision'))
    project.write_text(source)
    (directory / 'profiles.json').write_text(json.dumps(profiles))

if __name__ == '__main__':
    prepare(pathlib.Path(sys.argv[1]), pathlib.Path('ios/App/App.xcodeproj/project.pbxproj'),
            pathlib.Path.home() / 'Library/Developer/Xcode/UserData/Provisioning Profiles', os.environ['ASC_TEAM'])
