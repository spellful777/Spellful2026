require 'xcodeproj'
require 'fileutils'

# CI-only target: the App target and its shipped sources are unchanged.
project = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = project.targets.find { |target| target.name == 'App' }
abort 'Missing App target' unless app
abort 'Screenshot target already exists' if project.targets.any? { |target| target.name == 'SpellfulScreenshots' }

test = project.new_target(:ui_test_bundle, 'SpellfulScreenshots', :ios, '15.0')
test.add_dependency(app)
group = project.main_group.new_group('SpellfulScreenshots', 'SpellfulScreenshots')
FileUtils.mkdir_p('ios/App/SpellfulScreenshots')
%w[SpellfulScreenshots.swift ReadinessWindow.swift].each do |source|
  FileUtils.cp(File.join(__dir__, source), File.join('ios/App/SpellfulScreenshots', source))
  test.source_build_phase.add_file_reference(group.new_file(source))
end
test.build_configurations.each do |config|
  config.build_settings.merge!({
    'PRODUCT_NAME' => 'SpellfulScreenshots',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'SWIFT_VERSION' => '5.0',
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.spellful.app.screenshots',
    'TEST_TARGET_NAME' => 'App',
    'TARGETED_DEVICE_FAMILY' => '1,2',
    'CODE_SIGN_STYLE' => 'Automatic'
  })
end
project.root_object.attributes['TargetAttributes'] ||= {}
project.root_object.attributes['TargetAttributes'][test.uuid] = { 'TestTargetID' => app.uuid }
project.save
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(app, test)
scheme.save_as(project.path, 'SpellfulScreenshots', true)
