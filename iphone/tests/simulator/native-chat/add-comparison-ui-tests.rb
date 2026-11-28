require 'xcodeproj'
require 'pathname'

# Run from iphone/ in the simulator runner's disposable checkout.
project_path = ENV.fetch('COMPARISON_PROJECT', '.tmp/chat-comparison/App.xcodeproj')
project = Xcodeproj::Project.open(project_path)
host = project.targets.find { |target| target.name == 'App' }
target = project.new_target(:ui_test_bundle, 'ChatComparisonUITests', :ios, '16.0')
target.add_dependency(host)
sources = Pathname.new(__dir__).relative_path_from(Pathname.new(File.expand_path(File.dirname(project_path))))
group = project.main_group.new_group('Chat comparison UI tests', sources.to_s)
target.source_build_phase.add_file_reference(group.new_file('ChatComparisonUITests.swift'))
target.resources_build_phase.add_file_reference(group.new_file('chat-comparison.json'))
target.build_configurations.each do |config|
  config.build_settings.merge!({
    'PRODUCT_NAME' => 'ChatComparisonUITests',
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.blindmatch.marriage.chatcomparisonchecks',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'SWIFT_VERSION' => '5.0',
    'TEST_TARGET_NAME' => 'App'
  })
end
project.root_object.attributes['TargetAttributes'] ||= {}
project.root_object.attributes['TargetAttributes'][target.uuid] = { 'TestTargetID' => host.uuid }
project.save
scheme = Xcodeproj::XCScheme.new("#{project_path}/xcshareddata/xcschemes/App.xcscheme")
scheme.add_test_target(target)
scheme.save_as(project_path, 'App')
