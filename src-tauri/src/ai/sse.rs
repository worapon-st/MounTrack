//! Server-sent events, as every provider streams its answer. Only the data counts: what
//! kind of event it is, is in there too.

#[derive(Default)]
pub struct Events {
    line: Vec<u8>,
    data: String,
}

impl Events {
    /// Takes the next bytes, wherever they were cut, and gives the events that are complete.
    pub fn push(&mut self, bytes: &[u8]) -> Vec<String> {
        let mut found = Vec::new();
        for &byte in bytes {
            if byte == b'\n' {
                found.extend(self.end_line());
            } else {
                self.line.push(byte);
            }
        }
        found
    }

    /// The last event, when the server did not end it.
    pub fn end(&mut self) -> Option<String> {
        self.end_line();
        Some(std::mem::take(&mut self.data)).filter(|data| !data.is_empty())
    }

    fn end_line(&mut self) -> Option<String> {
        let line = std::mem::take(&mut self.line);
        let line = String::from_utf8_lossy(&line);
        let line = line.trim_end_matches('\r');
        if line.is_empty() {
            return Some(std::mem::take(&mut self.data)).filter(|data| !data.is_empty());
        }
        if let Some(data) = line.strip_prefix("data:") {
            if !self.data.is_empty() {
                self.data.push('\n');
            }
            self.data.push_str(data.strip_prefix(' ').unwrap_or(data));
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn events_are_whole_however_the_bytes_arrive() {
        let stream =
            "event: a\r\ndata: {\"x\": \"ภาษา\"}\r\n\r\n: ping\n\ndata: one\ndata: two\n\ndata: [DONE]"
                .as_bytes();
        for size in [1, 2, 3, 7, stream.len()] {
            let mut events = Events::default();
            let mut found: Vec<String> = stream.chunks(size).flat_map(|chunk| events.push(chunk)).collect();
            found.extend(events.end());
            assert_eq!(found, ["{\"x\": \"ภาษา\"}", "one\ntwo", "[DONE]"], "{size} bytes at a time");
        }
    }
}
