Pod::Spec.new do |s|
  s.name = 'BinottoPdf'
  s.version = '1.0.0'
  s.summary = 'Visualização e exportação local de perícias'
  s.author = 'Binotto'
  s.homepage = 'https://github.com/Lucaspaiva00/BINOTTO'
  s.license = { :type => 'Proprietary' }
  s.platform = :ios, '15.1'
  s.source = { :git => 'https://github.com/Lucaspaiva00/BINOTTO.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PDFKit', 'Photos', 'UIKit'
  s.source_files = '**/*.swift'
  s.swift_version = '5.9'
end
