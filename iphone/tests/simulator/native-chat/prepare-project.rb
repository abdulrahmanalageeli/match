require 'xcodeproj'
require 'fileutils'
require 'json'
require 'pathname'

# Run from iphone/. Generate a separate installable simulator app and a shared Xcode scheme.
root = Pathname.pwd
out = root.join('.tmp/chat-comparison')
fixtures = Pathname.new(__dir__)
entry = 'tests/simulator/native-chat/current-chat.html'
abort "Build the web fixture first (missing #{entry})" unless out.join('public', entry).file?
project = Xcodeproj::Project.new(out.join('App.xcodeproj').to_s, false, 56)
host = project.new_target(:application, 'App', :ios, '16.0')
host.build_configurations.each do |config|
  config.build_settings['SWIFT_ACTIVE_COMPILATION_CONDITIONS'] = '$(inherited) DEBUG' if config.name == 'Debug'
  config.build_settings.merge!({
    'PRODUCT_NAME' => 'App',
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.blindmatch.marriage.chatcomparison',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'INFOPLIST_KEY_CFBundleLocalizations' => ['ar', 'en'],
    'INFOPLIST_KEY_CFBundleDisplayName' => 'Wudayn Chat Preview',
    'INFOPLIST_KEY_UILaunchScreen_Generation' => 'YES',
    'SUPPORTED_PLATFORMS' => 'iphonesimulator',
    'TARGETED_DEVICE_FAMILY' => '1',
    'SWIFT_VERSION' => '5.0',
    'ASSETCATALOG_COMPILER_APPICON_NAME' => '',
    'CURRENT_PROJECT_VERSION' => '1',
    'MARKETING_VERSION' => '1.0'
  })
end
files = [fixtures.join('ComparisonHost.swift'), *fixtures.glob('NativeChat*.swift')]
abort 'Native chat controller source missing' if files.length < 2
files.each do |file|
  host.source_build_phase.add_file_reference(project.main_group.new_file(file.relative_path_from(out).to_s))
end

# Same pinned Capacitor package and local URL scheme as the member app's WKWebView.
package = project.new(Xcodeproj::Project::Object::XCLocalSwiftPackageReference)
package.relative_path = root.join('ios/App/CapApp-SPM').relative_path_from(out).to_s
project.root_object.package_references << package
product = project.new(Xcodeproj::Project::Object::XCSwiftPackageProductDependency)
product.package = package
product.product_name = 'CapApp-SPM'
host.package_product_dependencies << product
linked = project.new(Xcodeproj::Project::Object::PBXBuildFile)
linked.product_ref = product
host.frameworks_build_phase.files << linked

File.write(out.join('capacitor.config.json'), JSON.generate({
  appId: 'com.blindmatch.marriage.chatcomparison', appName: 'Wudayn Chat Preview',
  webDir: 'public', loggingBehavior: 'none', ios: { contentInset: 'never' }
}))
public_folder = project.main_group.new_file('public')
public_folder.last_known_file_type = 'folder'
host.resources_build_phase.add_file_reference(public_folder)
fixture = fixtures.join('chat-comparison.json')
data = JSON.parse(fixture.read)
resources = [
  out.join('capacitor.config.json'), fixture,
  root.join('public/demo/portraits', data.fetch('avatarAsset')),
  root.join('public/brand/arrival', data.fetch('photoAsset')),
  fixtures.join(data.fetch('voiceAsset'))
]
resources.each do |file|
  abort "Missing comparison resource #{file.basename}" unless file.file?
  host.resources_build_phase.add_file_reference(project.main_group.new_file(file.relative_path_from(out).to_s))
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(host, nil)
scheme.save_as(project.path, 'App')
