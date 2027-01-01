pub use format_parsers::fb2::*;

use crate::Chapter;

pub fn chapters(bytes: &[u8]) -> Result<Vec<Chapter>, String> {
    format_parsers::fb2::read_fb2_chapters(bytes).map(|chapters| {
        chapters
            .into_iter()
            .map(|chapter| Chapter {
                title: chapter.title,
                html: chapter.html,
            })
            .collect()
    })
}
