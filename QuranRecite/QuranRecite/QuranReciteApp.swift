import SwiftUI

@main
struct QuranReciteApp: App {
    @StateObject private var recitation = Recitation()

    var body: some Scene {
        WindowGroup {
            ReciteView()
                .environmentObject(recitation)
                .task { await recitation.start() }
        }
    }
}
